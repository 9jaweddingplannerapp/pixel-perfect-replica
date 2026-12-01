-- 0020_booking_payment_schedule
-- An agreed fee is rarely one payment. This splits it into deposit, milestones and
-- balance with due dates, records what has actually been received against each milestone,
-- and keeps `bookings.agreed_fee` / `bookings.amount_received` as the derived totals so the
-- couple's package and the vendor's dossier never disagree with the schedule.
--
-- Rule: once a booking has a schedule, those two booking columns are trigger-owned. Direct
-- writes (the old two-field payment editor) are rejected, so the totals cannot drift.

-- 1. Milestones ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.booking_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  label text NOT NULL,
  kind text NOT NULL DEFAULT 'milestone' CHECK (kind IN ('deposit', 'milestone', 'balance')),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid numeric NOT NULL DEFAULT 0 CHECK (paid >= 0),
  due_date date,
  paid_at timestamptz,
  sort int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_payments_booking
  ON public.booking_payments(booking_id, sort, due_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_payments TO authenticated;
GRANT ALL ON public.booking_payments TO service_role;
ALTER TABLE public.booking_payments ENABLE ROW LEVEL SECURITY;

-- The couple and the vendor own the conversation, and the planner who runs the plan sees it.
DROP POLICY IF EXISTS "booking participants manage payments" ON public.booking_payments;
CREATE POLICY "booking participants manage payments" ON public.booking_payments
FOR ALL TO authenticated
USING (public.is_booking_participant(booking_id) OR public.owns_plan(public.booking_plan(booking_id)))
WITH CHECK (public.is_booking_participant(booking_id) OR public.owns_plan(public.booking_plan(booking_id)));

-- 2. Milestone guard -----------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.booking_payments_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.booking_id := OLD.booking_id;
    NEW.created_at := OLD.created_at;
  END IF;

  NEW.label := COALESCE(NULLIF(trim(NEW.label), ''), 'Milestone');

  IF NEW.paid < 0 THEN
    RAISE EXCEPTION 'Amount received cannot be negative';
  END IF;
  IF NEW.paid > NEW.amount THEN
    RAISE EXCEPTION 'Amount received cannot exceed the milestone amount';
  END IF;

  IF NEW.paid > 0 THEN
    NEW.paid_at := COALESCE(NEW.paid_at, now());
  ELSE
    NEW.paid_at := NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS booking_payments_guard ON public.booking_payments;
CREATE TRIGGER booking_payments_guard BEFORE INSERT OR UPDATE ON public.booking_payments
FOR EACH ROW EXECUTE FUNCTION public.booking_payments_guard();

-- 3. Derived booking totals ----------------------------------------------------------
-- Every milestone change rewrites the booking totals. When the last milestone is removed
-- the booking is left as it was, so deleting a schedule does not silently wipe the fee.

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

  PERFORM set_config('app.payment_split', 'on', true);

  UPDATE public.bookings
     SET agreed_fee = scheduled,
         amount_received = received
   WHERE id = target;

  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS booking_payments_sync ON public.booking_payments;
CREATE TRIGGER booking_payments_sync
AFTER INSERT OR UPDATE OR DELETE ON public.booking_payments
FOR EACH ROW EXECUTE FUNCTION public.sync_booking_payment_totals();

-- 4. Bookings guard: totals belong to the schedule ------------------------------------
-- Same status rules as 0013, plus the lock that keeps the two derived columns honest.

CREATE OR REPLACE FUNCTION public.bookings_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_vendor boolean := public.is_vendor_owner(OLD.vendor_id);
  has_schedule boolean := EXISTS (SELECT 1 FROM public.booking_payments WHERE booking_id = OLD.id);
  from_schedule boolean := coalesce(current_setting('app.payment_split', true), '') = 'on';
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

-- 5. Backfill: every existing paid or quoted booking gets one milestone --------------
-- Historic bookings had a single fee and a single received amount, so they become one
-- "Agreed fee" milestone. The sync trigger then normalises the booking totals.

INSERT INTO public.booking_payments (booking_id, label, kind, amount, paid, due_date, paid_at, sort)
SELECT b.id,
       'Agreed fee',
       'balance',
       COALESCE(b.agreed_fee, 0),
       LEAST(COALESCE(b.amount_received, 0), COALESCE(b.agreed_fee, 0)),
       b.wedding_date,
       CASE WHEN COALESCE(b.amount_received, 0) > 0 THEN now() ELSE NULL END,
       1
  FROM public.bookings b
 WHERE COALESCE(b.agreed_fee, 0) > 0
   AND NOT EXISTS (SELECT 1 FROM public.booking_payments p WHERE p.booking_id = b.id);
