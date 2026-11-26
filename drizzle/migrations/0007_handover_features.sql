-- 0007_handover_features
-- Handover modules 2-7: budget achievement, Event Planner access, external vendor
-- mailbox, 40-second vendor auto-approval and booking payment tracking.

-- 1. Budget item achievement checkbox
ALTER TABLE public.budget_items
  ADD COLUMN IF NOT EXISTS achieved boolean NOT NULL DEFAULT false;

-- 2. Event Planner vendor assignment on wedding plans
ALTER TABLE public.wedding_plans
  ADD COLUMN IF NOT EXISTS planner_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_wedding_plans_planner_id ON public.wedding_plans(planner_id);

-- A vendor may read the plan behind a booking they own (vendor client dossier, module 6).
DROP POLICY IF EXISTS "vendors read booked plans" ON public.wedding_plans;
CREATE POLICY "vendors read booked plans" ON public.wedding_plans FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.plan_id = wedding_plans.id AND public.is_vendor_owner(b.vendor_id)
  )
);

-- 3. External vendor inquiries / mailbox
CREATE TABLE IF NOT EXISTS public.external_vendor_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.wedding_plans(id) ON DELETE CASCADE,
  client_id uuid NOT NULL DEFAULT auth.uid(),
  category text NOT NULL,
  vendor_name text NOT NULL,
  vendor_email text NOT NULL,
  vendor_phone text,
  state text NOT NULL,
  city text,
  wedding_date date,
  budget_allocated numeric,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'viewed', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_external_invites_plan
  ON public.external_vendor_invites(plan_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.external_vendor_invites TO authenticated;
GRANT ALL ON public.external_vendor_invites TO service_role;
ALTER TABLE public.external_vendor_invites ENABLE ROW LEVEL SECURITY;

-- RLS: only plan owners or assigned planners can view or send external invites
DROP POLICY IF EXISTS external_invites_access ON public.external_vendor_invites;
CREATE POLICY external_invites_access ON public.external_vendor_invites
FOR ALL TO authenticated
USING (public.owns_plan(plan_id))
WITH CHECK (public.owns_plan(plan_id));

-- The sender is always the signed-in user; new dispatches always start as 'sent'.
CREATE OR REPLACE FUNCTION public.external_invites_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.client_id := COALESCE(auth.uid(), NEW.client_id);
    NEW.status := 'sent';
    NEW.created_at := now();
  ELSE
    NEW.plan_id := OLD.plan_id;
    NEW.client_id := OLD.client_id;
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS external_invites_guard ON public.external_vendor_invites;
CREATE TRIGGER external_invites_guard BEFORE INSERT OR UPDATE ON public.external_vendor_invites
FOR EACH ROW EXECUTE FUNCTION public.external_invites_guard();

-- 4. owns_plan includes the assigned Event Planner.
-- The parameter keeps its existing name (_plan): Postgres cannot rename an input
-- parameter through CREATE OR REPLACE, and a rename would create a second function.
CREATE OR REPLACE FUNCTION public.owns_plan(_plan uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.wedding_plans wp
    WHERE wp.id = _plan
      AND (
        wp.user_id = auth.uid()
        OR wp.planner_id IN (
          SELECT v.id FROM public.vendors v WHERE v.user_id = auth.uid()
        )
      )
  );
$$;

-- 5. Auto-approval timer and social link verification on vendors
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS auto_approval_at timestamptz,
  ADD COLUMN IF NOT EXISTS social_verified boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_vendors_auto_approval
  ON public.vendors(auto_approval_at) WHERE status = 'pending';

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

  IF TG_OP = 'UPDATE'
     AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason) THEN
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
  END IF;

  RETURN NEW;
END $$;

-- Called by the vendor dashboard once the 40-second countdown finishes.
CREATE OR REPLACE FUNCTION public.approve_verified_vendor(_vendor uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v record;
BEGIN
  SELECT * INTO v FROM public.vendors WHERE id = _vendor;
  IF NOT FOUND OR v.user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not your vendor profile';
  END IF;
  IF v.status <> 'pending' THEN
    RETURN v.status;
  END IF;
  IF NOT v.social_verified OR v.auto_approval_at IS NULL THEN
    RAISE EXCEPTION 'This profile is not in the verified auto-approval pipeline';
  END IF;
  IF v.auto_approval_at > now() THEN
    RAISE EXCEPTION 'The 40 second verification window has not elapsed yet';
  END IF;

  UPDATE public.vendors SET status = 'approved' WHERE id = _vendor;
  RETURN 'approved';
END $$;
GRANT EXECUTE ON FUNCTION public.approve_verified_vendor(uuid) TO authenticated;

-- 6. Booking payment tracking (module 6: agreed fee, amount received, balance).
-- These are self-reported by the couple and vendor, exactly like budget payments.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS agreed_fee numeric,
  ADD COLUMN IF NOT EXISTS amount_received numeric NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_amounts_check') THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_amounts_check
      CHECK (COALESCE(agreed_fee, 0) >= 0 AND amount_received >= 0);
  END IF;
END $$;

-- 7. A new vendor application with a social / website link enters the 40-second
-- verification window straight away. The dashboard completes the approval once the
-- window has elapsed (see approve_verified_vendor above).
CREATE OR REPLACE FUNCTION public.vendors_start_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending'
     AND NEW.social_verified = false
     AND COALESCE(array_length(NEW.social_links, 1), 0) > 0 THEN
    UPDATE public.vendors
       SET social_verified = true,
           auto_approval_at = now() + interval '40 seconds'
     WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendors_start_verification ON public.vendors;
CREATE TRIGGER vendors_start_verification AFTER INSERT ON public.vendors
FOR EACH ROW EXECUTE FUNCTION public.vendors_start_verification();
