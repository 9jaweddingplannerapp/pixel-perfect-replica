-- 0022_timeline_tags_and_trust
-- Three connected changes:
--
-- 1. Day-of timeline items can be tagged to a vendor/booking, so the printable call sheet
--    groups the running order under the vendor responsible instead of printing one list.
-- 2. Vendor phone numbers stop being readable with the public anon key. The number stays on
--    `vendors` for booking alerts and the call sheet (booking participants), but a signed-out
--    visitor can no longer pull it from the API. In-app chat is the supported channel.
-- 3. A booking can seed the Nigerian 50 / 30 / 20 milestone split in one call, with the
--    progress payment two weeks before the wedding and the completion balance on the day.

-- 1. Timeline tagging ------------------------------------------------------------------

ALTER TABLE public.plan_timeline
  ADD COLUMN IF NOT EXISTS vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS plan_timeline_vendor_idx
  ON public.plan_timeline(plan_id, vendor_id, start_time);

-- The vendor is always derived from the booking so the two columns cannot disagree, and a
-- tag can never point at another wedding's booking.
CREATE OR REPLACE FUNCTION public.plan_timeline_tag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  allowed boolean;
BEGIN
  IF NEW.booking_id IS NOT NULL THEN
    SELECT plan_id, vendor_id INTO b FROM public.bookings WHERE id = NEW.booking_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'That booking does not exist';
    END IF;
    IF b.plan_id <> NEW.plan_id THEN
      RAISE EXCEPTION 'That booking belongs to another wedding plan';
    END IF;
    IF NEW.vendor_id IS NOT NULL AND NEW.vendor_id <> b.vendor_id THEN
      RAISE EXCEPTION 'The vendor does not match the tagged booking';
    END IF;
    NEW.vendor_id := b.vendor_id;
  ELSIF NEW.vendor_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.vendors v WHERE v.id = NEW.vendor_id AND v.status = 'approved'
    ) OR EXISTS (
      SELECT 1 FROM public.bookings bk WHERE bk.plan_id = NEW.plan_id AND bk.vendor_id = NEW.vendor_id
    ) INTO allowed;
    IF NOT allowed THEN
      RAISE EXCEPTION 'Tag an approved vendor or one with a booking on this plan';
    END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS plan_timeline_tag ON public.plan_timeline;
CREATE TRIGGER plan_timeline_tag BEFORE INSERT OR UPDATE ON public.plan_timeline
FOR EACH ROW EXECUTE FUNCTION public.plan_timeline_tag();

-- 2. Vendor phone is no longer public ---------------------------------------------------
-- Column-level grants replace the table-wide anon grant. Signed-in users keep the existing
-- table grant (RLS still limits which rows they see), so the call sheet, package and admin
-- views are unchanged.

REVOKE SELECT ON public.vendors FROM anon;
GRANT SELECT (
  id, business_name, categories, city, state, service_areas, description, social_links,
  price_range, price_tier, status, social_verified, years_experience, planning_packages,
  cac_number, created_at
) ON public.vendors TO anon;

-- 3. 50 / 30 / 20 milestone template ----------------------------------------------------

CREATE OR REPLACE FUNCTION public.seed_booking_milestones(_booking uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b record;
  total numeric;
  deposit numeric;
  progress numeric;
  balance numeric;
  today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
  progress_due date;
  balance_due date;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;
  IF NOT (public.is_booking_participant(_booking) OR public.owns_plan(b.plan_id)) THEN
    RAISE EXCEPTION 'Not your booking';
  END IF;
  IF EXISTS (SELECT 1 FROM public.booking_payments WHERE booking_id = _booking) THEN
    RAISE EXCEPTION 'This booking already has a payment schedule';
  END IF;

  total := round(COALESCE(b.agreed_fee, 0));
  IF total <= 0 THEN
    RAISE EXCEPTION 'Set the agreed fee before splitting it into milestones';
  END IF;

  deposit := round(total * 0.5);
  progress := round(total * 0.3);
  -- The last share absorbs the rounding so the three always add up to the fee exactly.
  balance := total - deposit - progress;

  IF b.wedding_date IS NULL THEN
    progress_due := NULL;
    balance_due := NULL;
  ELSE
    progress_due := GREATEST((b.wedding_date::date - 14), today);
    balance_due := GREATEST(b.wedding_date::date, today);
  END IF;

  INSERT INTO public.booking_payments (booking_id, label, kind, amount, due_date, sort) VALUES
    (_booking, 'Procurement deposit · 50%', 'deposit', deposit, today, 1),
    (_booking, 'Progress payment · 30%', 'milestone', progress, progress_due, 2),
    (_booking, 'Completion balance · 20%', 'balance', balance, balance_due, 3);

  RETURN 3;
END $$;

GRANT EXECUTE ON FUNCTION public.seed_booking_milestones(uuid) TO authenticated;
