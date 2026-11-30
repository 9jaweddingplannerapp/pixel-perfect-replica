-- 0008_plan_handover
-- A plan created by an Event Planner stays owned by the planner, and is linked to the
-- couple's own account through a single-use handover link. Both accounts then have
-- full access: owns_plan() covers the owner, the linked couple and the assigned planner.

-- 1. Couple account link and single-use handover link
ALTER TABLE public.wedding_plans
  ADD COLUMN IF NOT EXISTS couple_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS handoff_code text,
  ADD COLUMN IF NOT EXISTS handoff_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS handoff_created_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wedding_plans_handoff_code
  ON public.wedding_plans (upper(handoff_code)) WHERE handoff_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wedding_plans_couple_user_id
  ON public.wedding_plans(couple_user_id);

-- 2. owns_plan() now covers the owner, the linked couple and the assigned Event Planner.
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
        OR wp.couple_user_id = auth.uid()
        OR wp.planner_id IN (
          SELECT v.id FROM public.vendors v WHERE v.user_id = auth.uid()
        )
      )
  );
$$;

-- 3. Plan row policies: any plan member reads and updates; creation still stamps the
-- creator; deleting stays available to plan members.
-- The read policy repeats the owner check inline because INSERT ... RETURNING (used when
-- a plan is created) needs a read policy that already matches the brand-new row;
-- owns_plan() cannot see a row that is still being inserted.
DROP POLICY IF EXISTS "own plans" ON public.wedding_plans;
DROP POLICY IF EXISTS "plan members access" ON public.wedding_plans;
DROP POLICY IF EXISTS "plan members read" ON public.wedding_plans;
CREATE POLICY "plan members read" ON public.wedding_plans FOR SELECT TO authenticated
USING (auth.uid() = user_id OR auth.uid() = couple_user_id OR public.owns_plan(id));

DROP POLICY IF EXISTS "plan creators insert" ON public.wedding_plans;
CREATE POLICY "plan creators insert" ON public.wedding_plans FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "plan members update" ON public.wedding_plans;
CREATE POLICY "plan members update" ON public.wedding_plans FOR UPDATE TO authenticated
USING (public.owns_plan(id))
WITH CHECK (public.owns_plan(id));

DROP POLICY IF EXISTS "plan members delete" ON public.wedding_plans;
CREATE POLICY "plan members delete" ON public.wedding_plans FOR DELETE TO authenticated
USING (public.owns_plan(id));

-- 4. Ownership columns only change through the handover functions below.
CREATE OR REPLACE FUNCTION public.wedding_plans_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  handover boolean := coalesce(current_setting('app.plan_handoff', true), '') = 'on';
BEGIN
  IF handover THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.couple_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'A couple joins a plan through a handover link';
    END IF;
    NEW.handoff_code := NULL;
    NEW.handoff_expires_at := NULL;
    NEW.handoff_created_at := NULL;
  ELSE
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Cannot change plan owner';
    END IF;
    IF NEW.couple_user_id IS DISTINCT FROM OLD.couple_user_id THEN
      RAISE EXCEPTION 'Use the handover link to link a couple account';
    END IF;
    IF NEW.handoff_code IS DISTINCT FROM OLD.handoff_code
       OR NEW.handoff_expires_at IS DISTINCT FROM OLD.handoff_expires_at
       OR NEW.handoff_created_at IS DISTINCT FROM OLD.handoff_created_at THEN
      RAISE EXCEPTION 'Handover links are created by the plan owner';
    END IF;
  END IF;

  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS wedding_plans_guard ON public.wedding_plans;
CREATE TRIGGER wedding_plans_guard BEFORE INSERT OR UPDATE ON public.wedding_plans
FOR EACH ROW EXECUTE FUNCTION public.wedding_plans_guard();

-- 5. Linking accounts is not a plan edit, so it must not spend the daily allowance.
CREATE OR REPLACE FUNCTION public.plan_edit_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  -- status-only changes (mark complete / reopen) and account linking don't count
  IF (to_jsonb(NEW) - 'status' - 'updated_at' - 'user_id' - 'planner_id' - 'couple_user_id'
        - 'handoff_code' - 'handoff_expires_at' - 'handoff_created_at')
     = (to_jsonb(OLD) - 'status' - 'updated_at' - 'user_id' - 'planner_id' - 'couple_user_id'
        - 'handoff_code' - 'handoff_expires_at' - 'handoff_created_at') THEN
    RETURN NEW;
  END IF;
  SELECT count(*) INTO n FROM public.plan_edit_log WHERE plan_id = NEW.id AND created_at >= public.lagos_day_start();
  IF n >= 10 THEN RAISE EXCEPTION 'Daily edit limit reached: you can change this plan''s details 10 times a day. Try again tomorrow.'; END IF;
  INSERT INTO public.plan_edit_log(plan_id, user_id) VALUES (NEW.id, coalesce(auth.uid(), NEW.user_id));
  RETURN NEW;
END $$;

-- 6. Bookings, messages and appointments belong to plan members too, not only to the
-- account that happened to create the booking.
CREATE OR REPLACE FUNCTION public.is_booking_participant(_booking uuid) RETURNS boolean LANGUAGE sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b
    where b.id = _booking
      and (b.client_id = auth.uid() or public.is_vendor_owner(b.vendor_id) or public.owns_plan(b.plan_id))
  )
$$;

CREATE OR REPLACE FUNCTION public.booking_plan(_booking uuid) RETURNS uuid LANGUAGE sql stable security definer set search_path = public as $$
  select plan_id from public.bookings where id = _booking
$$;
GRANT EXECUTE ON FUNCTION public.booking_plan(uuid) TO authenticated;

DROP POLICY IF EXISTS "participants read booking" ON public.bookings;
CREATE POLICY "participants read booking" ON public.bookings FOR SELECT TO authenticated
USING (client_id = auth.uid() OR public.is_vendor_owner(vendor_id) OR public.owns_plan(plan_id));

DROP POLICY IF EXISTS "participants update booking" ON public.bookings;
CREATE POLICY "participants update booking" ON public.bookings FOR UPDATE TO authenticated
USING (client_id = auth.uid() OR public.is_vendor_owner(vendor_id) OR public.owns_plan(plan_id))
WITH CHECK (client_id = auth.uid() OR public.is_vendor_owner(vendor_id) OR public.owns_plan(plan_id));

CREATE OR REPLACE FUNCTION public.bookings_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare is_vendor boolean := public.is_vendor_owner(old.vendor_id);
begin
  if new.client_id <> old.client_id or new.vendor_id <> old.vendor_id or new.plan_id <> old.plan_id then
    raise exception 'Cannot reassign booking'; end if;
  if new.status is distinct from old.status then
    if is_vendor then
      if not (
        (old.status = 'PENDING_VENDOR_CONFIRMATION' and new.status in ('CONFIRMED','DECLINED','RESCHEDULE_REQUESTED')) or
        (old.status = 'CONFIRMED' and new.status in ('IN_PROGRESS','RESCHEDULE_REQUESTED','CANCELLED')) or
        (old.status = 'IN_PROGRESS' and new.status = 'COMPLETED')
      ) then raise exception 'Invalid status change'; end if;
    elsif old.client_id = auth.uid() or public.owns_plan(old.plan_id) then
      if not (
        (new.status = 'CANCELLED' and old.status in ('PENDING_VENDOR_CONFIRMATION','CONFIRMED','RESCHEDULE_REQUESTED')) or
        (old.status = 'RESCHEDULE_REQUESTED' and new.status = 'PENDING_VENDOR_CONFIRMATION')
      ) then raise exception 'Invalid status change'; end if;
    else raise exception 'Not allowed'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 7. A linked couple can review vendors booked for their plan.
DROP POLICY IF EXISTS "client writes review" ON public.vendor_reviews;
CREATE POLICY "plan members write review" ON public.vendor_reviews FOR INSERT TO authenticated
WITH CHECK (client_id = auth.uid() OR public.owns_plan(public.booking_plan(booking_id)));

DROP POLICY IF EXISTS "client or vendor updates review" ON public.vendor_reviews;
CREATE POLICY "plan members update review" ON public.vendor_reviews FOR UPDATE TO authenticated
USING (client_id = auth.uid() OR public.is_vendor_owner(vendor_id) OR public.owns_plan(public.booking_plan(booking_id)));

DROP POLICY IF EXISTS "client deletes review" ON public.vendor_reviews;
CREATE POLICY "plan members delete review" ON public.vendor_reviews FOR DELETE TO authenticated
USING (client_id = auth.uid() OR public.owns_plan(public.booking_plan(booking_id)));

CREATE OR REPLACE FUNCTION public.vendor_reviews_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO b FROM public.bookings WHERE id = NEW.booking_id;
    IF NOT FOUND OR NOT (b.client_id = auth.uid() OR public.owns_plan(b.plan_id)) THEN
      RAISE EXCEPTION 'You can only review your own bookings';
    END IF;
    IF b.status <> 'COMPLETED' THEN RAISE EXCEPTION 'You can review a vendor once the booking is completed'; END IF;
    NEW.vendor_id := b.vendor_id; NEW.client_id := b.client_id; NEW.vendor_reply := NULL;
    NEW.reviewer_name := COALESCE(NULLIF(NEW.reviewer_name,''), b.couple_names);
    RETURN NEW;
  END IF;
  NEW.booking_id := OLD.booking_id; NEW.vendor_id := OLD.vendor_id; NEW.client_id := OLD.client_id; NEW.created_at := OLD.created_at;
  IF public.is_vendor_owner(OLD.vendor_id) AND auth.uid() <> OLD.client_id THEN
    NEW.rating := OLD.rating; NEW.comment := OLD.comment; NEW.reviewer_name := OLD.reviewer_name;
  ELSE
    NEW.vendor_reply := OLD.vendor_reply;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- 8. Handover links. Creating one is limited to plan members (planner or owner),
-- redeeming one links the signed-in account as the couple and can only happen once.
CREATE OR REPLACE FUNCTION public.create_plan_handoff(_plan uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  code text;
  expiry timestamptz := now() + interval '7 days';
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF NOT public.owns_plan(_plan) THEN RAISE EXCEPTION 'Not your plan'; END IF;
  IF EXISTS (SELECT 1 FROM public.wedding_plans WHERE id = _plan AND couple_user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'This plan is already linked to a couple account';
  END IF;

  SELECT string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
    INTO code FROM generate_series(1, 10);

  PERFORM set_config('app.plan_handoff', 'on', true);
  UPDATE public.wedding_plans
     SET handoff_code = code,
         handoff_expires_at = expiry,
         handoff_created_at = now()
   WHERE id = _plan;
  PERFORM set_config('app.plan_handoff', '', true);

  RETURN jsonb_build_object('code', code, 'expires_at', expiry);
END $$;
REVOKE EXECUTE ON FUNCTION public.create_plan_handoff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_plan_handoff(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.plan_handoff_preview(_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE p jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to open this handover link'; END IF;
  SELECT jsonb_build_object(
           'plan_id', wp.id,
           'couple_names', wp.couple_names,
           'wedding_date', wp.wedding_date,
           'wedding_type', wp.wedding_type,
           'planner_name', v.business_name,
           'expires_at', wp.handoff_expires_at,
           'claimed', wp.couple_user_id IS NOT NULL,
           'expired', wp.handoff_expires_at IS NULL OR wp.handoff_expires_at <= now()
         )
    INTO p
    FROM public.wedding_plans wp
    LEFT JOIN public.vendors v ON v.id = wp.planner_id
   WHERE upper(wp.handoff_code) = upper(trim(_code));
  RETURN p;
END $$;
REVOKE EXECUTE ON FUNCTION public.plan_handoff_preview(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_handoff_preview(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_plan(_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wp record;
  planner_user uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;

  SELECT * INTO wp FROM public.wedding_plans
   WHERE upper(handoff_code) = upper(trim(_code))
   FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'This handover link is invalid or has already been used'; END IF;
  IF wp.handoff_expires_at IS NULL OR wp.handoff_expires_at <= now() THEN
    RAISE EXCEPTION 'This handover link has expired. Ask your planner for a new one.';
  END IF;
  IF wp.couple_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'This plan is already linked to a couple account';
  END IF;
  IF wp.user_id = auth.uid() THEN
    RAISE EXCEPTION 'This plan is already on your account';
  END IF;

  PERFORM set_config('app.plan_handoff', 'on', true);
  UPDATE public.wedding_plans
     SET couple_user_id = auth.uid(),
         handoff_code = NULL,
         handoff_expires_at = NULL,
         handoff_created_at = NULL
   WHERE id = wp.id;
  PERFORM set_config('app.plan_handoff', '', true);

  SELECT user_id INTO planner_user FROM public.vendors WHERE id = wp.planner_id;
  IF planner_user IS NOT NULL THEN
    PERFORM public.notify(planner_user, 'plan', 'Couple linked to a client plan',
      wp.couple_names || ' now has their own access to the wedding plan.',
      '/plans/' || wp.id, 'plan-claim-' || wp.id);
  END IF;

  RETURN wp.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_plan(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_plan(text) TO authenticated;
