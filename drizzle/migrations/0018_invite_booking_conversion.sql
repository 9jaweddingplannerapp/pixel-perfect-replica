-- 0018_invite_booking_conversion
-- Turns a claimed RFP into a real job. The vendor claims the request (0017), the planner
-- accepts them, and this migration creates the booking and mirrors the agreed amount into
-- the plan's budget so the printable package stays accurate.
--
-- Deliberate rule: `bookings.client_id` is the account that actually requested the job —
-- the invite's `client_id` (the couple or planner who sent the RFP), never the vendor who
-- claimed it. The vendor is `bookings.vendor_id`; the lead planner is filled by
-- `bookings_plan_attribution`. A claim alone never writes a booking.

-- 1. Conversion record ---------------------------------------------------------------

ALTER TABLE public.external_vendor_invites
  ADD COLUMN IF NOT EXISTS booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS budget_item_id uuid REFERENCES public.budget_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS agreed_amount numeric,
  ADD COLUMN IF NOT EXISTS converted_at timestamptz,
  ADD COLUMN IF NOT EXISTS converted_by uuid;

CREATE INDEX IF NOT EXISTS idx_external_invites_booking
  ON public.external_vendor_invites(booking_id);

-- 2. Guard: conversion columns are server-owned --------------------------------------
-- Same rule as the token and claim stamps: only the definer RPC (or the fee-sync trigger)
-- writes them. `app.invite_claim` is the transaction-local flag both of those open.

CREATE OR REPLACE FUNCTION public.external_invites_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE claiming boolean := coalesce(current_setting('app.invite_claim', true), '') = 'on';
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.client_id := COALESCE(auth.uid(), NEW.client_id);
    NEW.status := 'sent';
    NEW.created_at := now();
    NEW.invite_token := COALESCE(NULLIF(trim(NEW.invite_token), ''), 'rfp_' || replace(gen_random_uuid()::text, '-', ''));
    NEW.booking_id := NULL;
    NEW.budget_item_id := NULL;
    NEW.agreed_amount := NULL;
    NEW.converted_at := NULL;
    NEW.converted_by := NULL;
  ELSE
    NEW.plan_id := OLD.plan_id;
    NEW.client_id := OLD.client_id;
    NEW.created_at := OLD.created_at;
    NEW.invite_token := OLD.invite_token;
    IF NOT claiming AND NOT public.has_role(auth.uid(), 'system_admin') THEN
      NEW.viewed_at := OLD.viewed_at;
      NEW.claimed_at := OLD.claimed_at;
      NEW.claimed_by := OLD.claimed_by;
      NEW.claimed_vendor_id := OLD.claimed_vendor_id;
      NEW.booking_id := OLD.booking_id;
      NEW.budget_item_id := OLD.budget_item_id;
      NEW.agreed_amount := OLD.agreed_amount;
      NEW.converted_at := OLD.converted_at;
      NEW.converted_by := OLD.converted_by;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- 3. Accept a claimed vendor: booking + budget ---------------------------------------
-- The planner (or the plan's couple) accepts. The RPC is idempotent: the second call
-- returns the same booking instead of creating a duplicate. The 23505 branch covers the
-- `bookings_no_dup` index, so a pre-existing pending request is reported instead of
-- silently duplicated.

CREATE OR REPLACE FUNCTION public.convert_external_invite_to_booking(
  _invite uuid,
  _service text DEFAULT NULL,
  _agreed_amount numeric DEFAULT NULL,
  _requested_at timestamptz DEFAULT NULL,
  _service_method text DEFAULT 'EVENT/VENUE SERVICE',
  _notes text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv record;
  wp record;
  v record;
  uid uuid := auth.uid();
  method text := COALESCE(NULLIF(trim(_service_method), ''), 'EVENT/VENUE SERVICE');
  svc text;
  amount numeric;
  category text;
  booking uuid;
  item uuid;
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in to accept this vendor.');
  END IF;

  SELECT * INTO inv FROM public.external_vendor_invites WHERE id = _invite FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This request no longer exists.');
  END IF;

  IF NOT (public.owns_plan(inv.plan_id) OR inv.client_id = uid OR public.has_role(uid, 'system_admin')) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Only the couple or the plan planner can accept this vendor.');
  END IF;

  IF inv.booking_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_converted', true,
      'booking_id', inv.booking_id,
      'budget_item_id', inv.budget_item_id,
      'agreed_amount', inv.agreed_amount,
      'status', inv.status
    );
  END IF;

  IF inv.status = 'declined' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This request was declined and cannot be booked.');
  END IF;
  IF inv.claimed_vendor_id IS NULL OR inv.claimed_at IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'The vendor has not claimed this request yet.');
  END IF;

  IF method NOT IN ('HOME SERVICE', 'WALK-IN', 'VENDOR LOCATION', 'EVENT/VENUE SERVICE') THEN
    method := 'EVENT/VENUE SERVICE';
  END IF;

  SELECT * INTO wp FROM public.wedding_plans WHERE id = inv.plan_id;
  SELECT * INTO v FROM public.vendors WHERE id = inv.claimed_vendor_id;

  svc := COALESCE(NULLIF(trim(_service), ''), inv.category);
  amount := COALESCE(_agreed_amount, inv.budget_allocated, 0);
  IF amount < 0 THEN amount := 0; END IF;

  PERFORM set_config('app.invite_claim', 'on', true);

  BEGIN
    INSERT INTO public.bookings (
      plan_id, client_id, vendor_id, couple_names, wedding_date, service, requested_at,
      location, service_method, details, guest_count, notes, agreed_fee
    ) VALUES (
      inv.plan_id,
      inv.client_id, -- the account that requested the job; never the claiming vendor
      inv.claimed_vendor_id,
      wp.couple_names,
      COALESCE(inv.wedding_date, wp.wedding_date),
      svc,
      _requested_at,
      wp.venue,
      method,
      inv.message,
      wp.guest_count,
      NULLIF(trim(_notes), ''),
      amount
    ) RETURNING id INTO booking;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'A pending request for this vendor and service already exists — open the booking instead.'
    );
  END;

  -- Budget categories follow the expense form so the new row lands in a known bucket.
  category := CASE inv.category
    WHEN 'Venue' THEN 'Venue'
    WHEN 'Caterer' THEN 'Catering'
    WHEN 'Cook' THEN 'Catering'
    WHEN 'Drinks' THEN 'Drinks'
    WHEN 'Photographer' THEN 'Photography & Video'
    WHEN 'Videographer' THEN 'Photography & Video'
    WHEN 'Makeup Artist' THEN 'Makeup & Hair'
    WHEN 'Hair Stylist' THEN 'Makeup & Hair'
    WHEN 'Decorator' THEN 'Decor'
    WHEN 'Florist' THEN 'Decor'
    WHEN 'MC' THEN 'Entertainment'
    WHEN 'DJ' THEN 'Entertainment'
    WHEN 'Live Band' THEN 'Entertainment'
    WHEN 'Cake Designer' THEN 'Cake'
    WHEN 'Bridal Wear' THEN 'Attire & Aso Ebi'
    WHEN 'Groom Wear' THEN 'Attire & Aso Ebi'
    WHEN 'Fashion Designer' THEN 'Attire & Aso Ebi'
    WHEN 'Aso Ebi' THEN 'Attire & Aso Ebi'
    WHEN 'Invitations and Stationery' THEN 'Stationery'
    WHEN 'Souvenirs' THEN 'Souvenirs'
    WHEN 'Transportation' THEN 'Transportation'
    WHEN 'Rentals' THEN 'Rentals'
    WHEN 'Traditional Wedding Specialist' THEN 'Traditional items'
    ELSE 'Other'
  END;

  INSERT INTO public.budget_items (
    plan_id, category, description, estimated, actual, paid, expense_date, notes
  ) VALUES (
    inv.plan_id,
    category,
    v.business_name || ' · ' || svc,
    amount,
    amount,
    0,
    wp.wedding_date,
    'Auto-synced from RFP ' || left(inv.invite_token, 12) || ' when the vendor was accepted.'
  ) RETURNING id INTO item;

  UPDATE public.external_vendor_invites
     SET booking_id = booking,
         budget_item_id = item,
         agreed_amount = amount,
         converted_at = now(),
         converted_by = uid,
         status = 'accepted'
   WHERE id = inv.id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_converted', false,
    'booking_id', booking,
    'budget_item_id', item,
    'agreed_amount', amount,
    'status', 'accepted',
    'client_id', inv.client_id,
    'budget_category', category
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.convert_external_invite_to_booking(uuid, text, numeric, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_external_invite_to_booking(uuid, text, numeric, timestamptz, text, text) TO authenticated;

-- 4. Keep the budget row honest when the fee changes ---------------------------------
-- The planner can still adjust `bookings.agreed_fee` from the bookings tab; the synced
-- expense follows it instead of drifting out of date.

CREATE OR REPLACE FUNCTION public.sync_invite_booking_budget()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.agreed_fee IS NOT DISTINCT FROM OLD.agreed_fee THEN
    RETURN NEW;
  END IF;

  PERFORM set_config('app.invite_claim', 'on', true);

  UPDATE public.budget_items b
     SET estimated = COALESCE(NEW.agreed_fee, 0),
         actual = COALESCE(NEW.agreed_fee, 0)
   WHERE b.id IN (
     SELECT i.budget_item_id
       FROM public.external_vendor_invites i
      WHERE i.booking_id = NEW.id
        AND i.budget_item_id IS NOT NULL
   );

  UPDATE public.external_vendor_invites i
     SET agreed_amount = NEW.agreed_fee
   WHERE i.booking_id = NEW.id;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sync_invite_booking_budget ON public.bookings;
CREATE TRIGGER sync_invite_booking_budget AFTER UPDATE OF agreed_fee ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.sync_invite_booking_budget();
