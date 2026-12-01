-- 0013_vendor_planner_onboarding
-- Three related gaps closed together:
--   1. Event Planners get their own onboarding fields (CAC number, years in business,
--      package types) instead of only a category dropdown entry.
--   2. Vendors can publish the Nigerian bank account their clients pay into, so
--      invoices and the printable package have a payment destination.
--   3. A booking made from a plan that has a lead planner is tagged with that planner,
--      and every plan member (couple + planner + hired vendor) is notified.
--
-- Three-way read access already held before this migration: `owns_plan()` covers the
-- plan owner, the linked couple account and the assigned planner, and every booking
-- policy in 0008 routes through it. What was missing was attribution: the vendor saw
-- only the account that pressed "Request booking", and the couple was not notified.

-- 1. Vendor payout details and planner credentials -------------------------------

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS account_number text,
  ADD COLUMN IF NOT EXISTS account_name text,
  ADD COLUMN IF NOT EXISTS cac_number text,
  ADD COLUMN IF NOT EXISTS years_experience integer,
  ADD COLUMN IF NOT EXISTS planning_packages text[] NOT NULL DEFAULT '{}';

-- NUBAN account numbers are 10 digits; NULL means "not provided yet".
ALTER TABLE public.vendors DROP CONSTRAINT IF EXISTS vendors_account_number_check;
ALTER TABLE public.vendors ADD CONSTRAINT vendors_account_number_check
  CHECK (account_number IS NULL OR account_number ~ '^[0-9]{10}$');

ALTER TABLE public.vendors DROP CONSTRAINT IF EXISTS vendors_years_experience_check;
ALTER TABLE public.vendors ADD CONSTRAINT vendors_years_experience_check
  CHECK (years_experience IS NULL OR (years_experience >= 0 AND years_experience <= 70));

-- 2. Planner signup: /register/planner sends account_type = 'planner' and always ends
-- up with the Event Planner category, even if the form only sent extra categories.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r text := coalesce(new.raw_user_meta_data->>'role', 'client');
  planner boolean := coalesce(new.raw_user_meta_data->>'account_type', '') = 'planner';
  cats text[] := coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'categories')), '{}');
BEGIN
  insert into public.profiles (id, full_name, phone, city, state)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
          new.raw_user_meta_data->>'phone', new.raw_user_meta_data->>'city', new.raw_user_meta_data->>'state');
  if r = 'vendor' then
    insert into public.user_roles (user_id, role) values (new.id, 'vendor');

    if planner then
      if not ('Event Planner' = any(cats)) then
        cats := array_prepend('Event Planner', cats);
      end if;
      -- vendors_guard allows at most 3 categories.
      if array_length(cats, 1) > 3 then cats := cats[1:3]; end if;
    end if;

    insert into public.vendors (
      user_id, business_name, categories, city, state, service_areas, description,
      social_links, phone, cac_number, years_experience, planning_packages
    )
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'business_name', 'My Business'),
      cats,
      new.raw_user_meta_data->>'city',
      new.raw_user_meta_data->>'state',
      new.raw_user_meta_data->>'service_areas',
      new.raw_user_meta_data->>'description',
      coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'social_links')), '{}'),
      new.raw_user_meta_data->>'phone',
      nullif(trim(coalesce(new.raw_user_meta_data->>'cac_number', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data->>'years_experience', '')), '')::int,
      coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'planning_packages')), '{}')
    );
  else
    insert into public.user_roles (user_id, role) values (new.id, 'client');
  end if;
  return new;
end $$;

-- 3. Booking attribution: the lead planner of the plan is recorded on every booking,
-- together with the planner's business name at the time of the request. The couple
-- still owns the plan; `client_id` stays the account that pressed the button.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS planner_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS planner_name text;

CREATE INDEX IF NOT EXISTS idx_bookings_planner_id ON public.bookings(planner_id);

CREATE OR REPLACE FUNCTION public.bookings_plan_attribution() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.planner_id IS NULL THEN
    SELECT wp.planner_id INTO NEW.planner_id FROM public.wedding_plans wp WHERE wp.id = NEW.plan_id;
  END IF;
  IF NEW.planner_id IS NOT NULL AND NEW.planner_name IS NULL THEN
    SELECT v.business_name INTO NEW.planner_name FROM public.vendors v WHERE v.id = NEW.planner_id;
  END IF;
  IF NEW.couple_names IS NULL THEN
    SELECT wp.couple_names INTO NEW.couple_names FROM public.wedding_plans wp WHERE wp.id = NEW.plan_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS bookings_plan_attribution ON public.bookings;
CREATE TRIGGER bookings_plan_attribution BEFORE INSERT ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.bookings_plan_attribution();

-- planner_id is provenance, never a field the UI may rewrite.
CREATE OR REPLACE FUNCTION public.bookings_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare is_vendor boolean := public.is_vendor_owner(old.vendor_id);
begin
  if new.client_id <> old.client_id or new.vendor_id <> old.vendor_id or new.plan_id <> old.plan_id
     or new.planner_id is distinct from old.planner_id then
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

-- 4. Notifications reach all three sides of a booking: the hired vendor, the couple
-- (plan owner and linked account) and the lead planner. notify() already skips the
-- account that made the change and dedupes per user.
CREATE OR REPLACE FUNCTION public.notify_booking_party(_booking uuid, _kind text, _title text, _body text, _key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b record;
  vuser uuid;
  planner_user uuid;
  member uuid;
BEGIN
  SELECT bk.client_id, bk.plan_id, bk.planner_id, v.user_id AS vu
    INTO b
    FROM public.bookings bk
    JOIN public.vendors v ON v.id = bk.vendor_id
   WHERE bk.id = _booking;
  IF NOT FOUND THEN RETURN; END IF;

  PERFORM public.notify(b.vu, _kind, _title, _body, '/vendor', _key);

  SELECT user_id INTO planner_user FROM public.vendors WHERE id = b.planner_id;

  FOR member IN
    SELECT b.client_id
    UNION
    SELECT planner_user
    UNION
    SELECT wp.user_id FROM public.wedding_plans wp WHERE wp.id = b.plan_id
    UNION
    SELECT wp.couple_user_id FROM public.wedding_plans wp
     WHERE wp.id = b.plan_id AND wp.couple_user_id IS NOT NULL
  LOOP
    PERFORM public.notify(member, _kind, _title, _body, '/plans/' || b.plan_id || '/bookings', _key);
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_booking_party(uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;
