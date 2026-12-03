-- Vendor account governance: suspended and blacklisted vendors.
--
-- `suspended` is a temporary hold (a dispute, non-compliance, a profile that needs work) and
-- `blacklisted` is a permanent revocation (fraud, failure to appear). Both take the vendor out
-- of public search instantly, because the public read policy still matches `status = 'approved'`
-- only, and both need a reason on the row so the vendor and the admin desk can see why.
--
-- Only `system_admin` may move a vendor into or out of these states (vendors_guard), the same
-- rule that already governs approval.

ALTER TABLE public.vendors DROP CONSTRAINT IF EXISTS vendors_status_check;
ALTER TABLE public.vendors
  ADD CONSTRAINT vendors_status_check
  CHECK (status IN ('pending', 'approved', 'declined', 'suspended', 'blacklisted'));

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS status_reason text,
  ADD COLUMN IF NOT EXISTS status_updated_at timestamptz;

CREATE OR REPLACE FUNCTION public.vendors_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_admin boolean;
BEGIN
  IF array_length(NEW.categories, 1) > 3 THEN
    RAISE EXCEPTION 'A vendor may have at most 3 categories';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'Cannot change owner';
  END IF;

  -- Verification can only start once a social / website link is on the profile.
  IF TG_OP = 'UPDATE' AND NEW.social_verified AND NOT OLD.social_verified THEN
    IF COALESCE(array_length(NEW.social_links, 1), 0) = 0 THEN
      RAISE EXCEPTION 'Add a social media or website link before verification can start';
    END IF;
    IF NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'Only pending applications enter the verification pipeline';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status_updated_at := COALESCE(NEW.status_updated_at, now());
  END IF;

  IF TG_OP = 'UPDATE'
     AND (NEW.status IS DISTINCT FROM OLD.status
          OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason
          OR NEW.status_reason IS DISTINCT FROM OLD.status_reason) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'system_admin'
    ) INTO is_admin;

    -- Allow system admins OR the automated verified pipeline (40s elapsed) to approve.
    IF NOT is_admin THEN
      IF NOT (
        OLD.status = 'pending'
        AND NEW.status = 'approved'
        AND OLD.social_verified = true
        AND OLD.auto_approval_at IS NOT NULL
        AND OLD.auto_approval_at <= now()
      ) THEN
        RAISE EXCEPTION 'Only system administrators can change vendor approval status.';
      END IF;
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      -- A vendor must always be able to read why they were turned off.
      IF NEW.status IN ('declined', 'suspended', 'blacklisted')
         AND COALESCE(btrim(NEW.status_reason), '') = '' THEN
        RAISE EXCEPTION 'Add a reason before setting a vendor to %', NEW.status;
      END IF;
      NEW.status_updated_at := now();
      -- Reinstating clears the old reason so it cannot be mistaken for the current state.
      IF NEW.status IN ('approved', 'pending') THEN
        NEW.status_reason := NULL;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END $$;

-- A suspended or blacklisted vendor cannot receive new booking requests. Existing bookings are
-- left alone so a dispute or a payout can still be wrapped up.
CREATE OR REPLACE FUNCTION public.bookings_vendor_accepting()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  vendor_status text;
BEGIN
  SELECT status INTO vendor_status FROM public.vendors WHERE id = NEW.vendor_id;
  IF vendor_status IN ('suspended', 'blacklisted') THEN
    RAISE EXCEPTION 'This vendor is not accepting new booking requests';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS bookings_vendor_accepting ON public.bookings;
CREATE TRIGGER bookings_vendor_accepting
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.bookings_vendor_accepting();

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
  vendor_status text;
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
    -- Re-opening a declined or rescheduled request is a new ask, so the vendor must still be
    -- accepting work.
    IF NEW.status = 'PENDING_VENDOR_CONFIRMATION' THEN
      SELECT status INTO vendor_status FROM public.vendors WHERE id = OLD.vendor_id;
      IF vendor_status IN ('suspended', 'blacklisted') THEN
        RAISE EXCEPTION 'This vendor is not accepting new booking requests';
      END IF;
    END IF;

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
