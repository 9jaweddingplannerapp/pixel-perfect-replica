-- 0021_harden_payment_sync
-- 0020 introduced the schedule and its derived booking totals. A probe showed the bypass
-- flag it used was too broad: `app.payment_split = 'on'` stayed set for the rest of the
-- transaction, so a later direct write to `bookings.amount_received` in that same
-- transaction was not rejected. Narrow it to the exact booking id being synced and clear it
-- as soon as the update finishes, so only the trigger's own write is allowed through.

CREATE OR REPLACE FUNCTION public.sync_booking_payment_totals()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid := COALESCE(NEW.booking_id, OLD.booking_id);
  scheduled numeric;
  received numeric;
  remaining int;
BEGIN
  SELECT COALESCE(sum(amount), 0), COALESCE(sum(paid), 0), count(*)
    INTO scheduled, received, remaining
    FROM public.booking_payments
   WHERE booking_id = target;

  IF remaining = 0 THEN
    RETURN NULL;
  END IF;

  -- Scoped to this booking only, and reset immediately after the derived write.
  PERFORM set_config('app.payment_split', target::text, true);

  UPDATE public.bookings
     SET agreed_fee = scheduled,
         amount_received = received
   WHERE id = target;

  PERFORM set_config('app.payment_split', '', true);

  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.bookings_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_vendor boolean := public.is_vendor_owner(OLD.vendor_id);
  has_schedule boolean := EXISTS (SELECT 1 FROM public.booking_payments WHERE booking_id = OLD.id);
  from_schedule boolean := coalesce(current_setting('app.payment_split', true), '') = OLD.id::text;
BEGIN
  IF NEW.client_id <> OLD.client_id OR NEW.vendor_id <> OLD.vendor_id OR NEW.plan_id <> OLD.plan_id
     OR NEW.planner_id IS DISTINCT FROM OLD.planner_id THEN
    RAISE EXCEPTION 'Cannot reassign booking';
  END IF;

  IF has_schedule AND NOT from_schedule
     AND (NEW.agreed_fee IS DISTINCT FROM OLD.agreed_fee OR NEW.amount_received IS DISTINCT FROM OLD.amount_received) THEN
    RAISE EXCEPTION 'This booking is paid on a schedule — edit the milestones instead';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF is_vendor THEN
      IF NOT (
        (OLD.status = 'PENDING_VENDOR_CONFIRMATION' AND NEW.status IN ('CONFIRMED','DECLINED','RESCHEDULE_REQUESTED')) OR
        (OLD.status = 'CONFIRMED' AND NEW.status IN ('IN_PROGRESS','RESCHEDULE_REQUESTED','CANCELLED')) OR
        (OLD.status = 'IN_PROGRESS' AND NEW.status = 'COMPLETED')
      ) THEN RAISE EXCEPTION 'Invalid status change'; END IF;
    ELSIF OLD.client_id = auth.uid() OR public.owns_plan(OLD.plan_id) THEN
      IF NOT (
        (NEW.status = 'CANCELLED' AND OLD.status IN ('PENDING_VENDOR_CONFIRMATION','CONFIRMED','RESCHEDULE_REQUESTED')) OR
        (OLD.status = 'RESCHEDULE_REQUESTED' AND NEW.status = 'PENDING_VENDOR_CONFIRMATION')
      ) THEN RAISE EXCEPTION 'Invalid status change'; END IF;
    ELSE RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END $$;
