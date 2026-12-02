-- 0023_vendor_contacts_and_content
-- Two changes:
--
-- 1. Vendor phone numbers leave the `vendors` row (which every signed-in account can
--    read) and move to `vendor_contacts`, readable only by that vendor's owner, platform
--    admins, and the couple/planner who actually has a booking with them.
-- 2. The legal pages and the landing page copy become data: `content_pages`,
--    `content_sections` and `platform_settings` are seeded here and edited in the admin
--    portal under Platform settings, grouped into pages with their own nav links.

-- 1. Vendor contact details ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.vendor_contacts (
  vendor_id uuid PRIMARY KEY REFERENCES public.vendors(id) ON DELETE CASCADE,
  phone text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendor_contacts ENABLE ROW LEVEL SECURITY;

-- Anonymous visitors never see the table at all, at any row.
REVOKE ALL ON public.vendor_contacts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_contacts TO authenticated;
GRANT ALL ON public.vendor_contacts TO service_role;

DROP POLICY IF EXISTS "vendor reads own contact" ON public.vendor_contacts;
CREATE POLICY "vendor reads own contact" ON public.vendor_contacts FOR SELECT TO authenticated
USING (public.is_vendor_owner(vendor_id));

-- A couple, or the planner managing their plan, sees the number of a vendor they have
-- actually booked. Saving a vendor is not enough to reveal it.
DROP POLICY IF EXISTS "booking participants read contact" ON public.vendor_contacts;
CREATE POLICY "booking participants read contact" ON public.vendor_contacts FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.bookings b
  WHERE b.vendor_id = vendor_contacts.vendor_id
    AND (public.is_booking_participant(b.id) OR public.owns_plan(b.plan_id))
));

DROP POLICY IF EXISTS "admin reads vendor contacts" ON public.vendor_contacts;
CREATE POLICY "admin reads vendor contacts" ON public.vendor_contacts FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "vendor writes own contact" ON public.vendor_contacts;
CREATE POLICY "vendor writes own contact" ON public.vendor_contacts FOR INSERT TO authenticated
WITH CHECK (public.is_vendor_owner(vendor_id));

DROP POLICY IF EXISTS "vendor updates own contact" ON public.vendor_contacts;
CREATE POLICY "vendor updates own contact" ON public.vendor_contacts FOR UPDATE TO authenticated
USING (public.is_vendor_owner(vendor_id))
WITH CHECK (public.is_vendor_owner(vendor_id));

DROP POLICY IF EXISTS "vendor deletes own contact" ON public.vendor_contacts;
CREATE POLICY "vendor deletes own contact" ON public.vendor_contacts FOR DELETE TO authenticated
USING (public.is_vendor_owner(vendor_id));

CREATE OR REPLACE FUNCTION public.vendor_contact_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS vendor_contact_touch ON public.vendor_contacts;
CREATE TRIGGER vendor_contact_touch BEFORE INSERT OR UPDATE ON public.vendor_contacts
FOR EACH ROW EXECUTE FUNCTION public.vendor_contact_touch();

-- Move every number already collected, then remove the public column.
INSERT INTO public.vendor_contacts (vendor_id, phone)
SELECT id, nullif(trim(phone), '')
FROM public.vendors
WHERE phone IS NOT NULL AND trim(phone) <> ''
ON CONFLICT (vendor_id) DO NOTHING;

ALTER TABLE public.vendors DROP COLUMN IF EXISTS phone;

-- Signup, workspace activation and deal-token claims all used to write the number on
-- the vendors row; they now write it beside the profile, after the profile exists.

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r text := coalesce(new.raw_user_meta_data->>'role', 'client');
  planner boolean := coalesce(new.raw_user_meta_data->>'account_type', '') = 'planner';
  cats text[] := coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'categories')), '{}');
  created_vendor uuid;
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
      social_links, cac_number, years_experience, planning_packages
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
      nullif(trim(coalesce(new.raw_user_meta_data->>'cac_number', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data->>'years_experience', '')), '')::int,
      coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data->'planning_packages')), '{}')
    )
    RETURNING id INTO created_vendor;

    INSERT INTO public.vendor_contacts (vendor_id, phone)
    VALUES (created_vendor, nullif(trim(coalesce(new.raw_user_meta_data->>'phone', '')), ''))
    ON CONFLICT (vendor_id) DO NOTHING;
  else
    insert into public.user_roles (user_id, role) values (new.id, 'client');
  end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.activate_vendor_workspace(
  _business_name text,
  _category text DEFAULT NULL,
  _planner boolean DEFAULT false,
  _city text DEFAULT NULL,
  _state text DEFAULT NULL,
  _phone text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  v record;
  cat text;
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in to activate a business workspace.');
  END IF;

  SELECT * INTO v FROM public.vendors WHERE user_id = uid;
  IF FOUND THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (uid, 'vendor')
    ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object(
      'ok', true,
      'vendor_id', v.id,
      'business_name', v.business_name,
      'created', false,
      'planner', 'Event Planner' = ANY(v.categories),
      'category', v.categories[1]
    );
  END IF;

  IF coalesce(trim(_business_name), '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Enter your business or planner name.');
  END IF;

  cat := CASE WHEN _planner THEN 'Event Planner' ELSE coalesce(nullif(trim(_category), ''), 'Other') END;

  INSERT INTO public.vendors (user_id, business_name, categories, city, state, service_areas)
  VALUES (uid, trim(_business_name), ARRAY[cat], _city, _state, _city)
  RETURNING * INTO v;

  INSERT INTO public.vendor_contacts (vendor_id, phone)
  VALUES (v.id, nullif(trim(coalesce(_phone, '')), ''))
  ON CONFLICT (vendor_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role) VALUES (uid, 'vendor')
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'vendor_id', v.id,
    'business_name', v.business_name,
    'created', true,
    'planner', _planner,
    'category', cat
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.activate_vendor_workspace(text, text, boolean, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_vendor_workspace(text, text, boolean, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_external_invite(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv record;
  v record;
  created boolean := false;
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in to claim this request.');
  END IF;

  PERFORM set_config('app.invite_claim', 'on', true);

  SELECT * INTO inv
    FROM public.external_vendor_invites
   WHERE invite_token = _token
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This request link is not valid.');
  END IF;
  IF inv.status = 'declined' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This request has already been closed.');
  END IF;
  IF inv.claimed_by IS NOT NULL AND inv.claimed_by <> uid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Another business has already claimed this request.');
  END IF;

  IF inv.claimed_by = uid AND inv.claimed_vendor_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'vendor_id', inv.claimed_vendor_id,
      'business_name', inv.vendor_name,
      'created_profile', false,
      'already_claimed', true
    );
  END IF;

  SELECT * INTO v FROM public.vendors WHERE user_id = uid;

  IF NOT FOUND THEN
    INSERT INTO public.vendors (user_id, business_name, categories, city, state, service_areas)
    VALUES (uid, inv.vendor_name, ARRAY[inv.category], inv.city, inv.state, inv.city)
    RETURNING * INTO v;
    created := true;

    INSERT INTO public.vendor_contacts (vendor_id, phone)
    VALUES (v.id, nullif(trim(coalesce(inv.vendor_phone, '')), ''))
    ON CONFLICT (vendor_id) DO NOTHING;
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (uid, 'vendor')
  ON CONFLICT DO NOTHING;

  UPDATE public.external_vendor_invites
     SET status = 'accepted',
         viewed_at = COALESCE(viewed_at, now()),
         claimed_at = now(),
         claimed_by = uid,
         claimed_vendor_id = v.id
   WHERE id = inv.id;

  RETURN jsonb_build_object(
    'ok', true,
    'vendor_id', v.id,
    'business_name', v.business_name,
    'created_profile', created,
    'already_claimed', false
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.claim_external_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_external_invite(text) TO authenticated;

-- 2. Editable pages, sections and settings --------------------------------------------

CREATE TABLE IF NOT EXISTS public.content_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  title text NOT NULL,
  group_name text NOT NULL DEFAULT 'Legal',
  nav_label text,
  nav_location text NOT NULL DEFAULT 'footer' CHECK (nav_location IN ('header', 'footer', 'none')),
  summary text,
  sort integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE INDEX IF NOT EXISTS idx_content_pages_nav ON public.content_pages(nav_location, sort);

CREATE TABLE IF NOT EXISTS public.content_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.content_pages(id) ON DELETE CASCADE,
  key text NOT NULL,
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('hero', 'text', 'features', 'cards', 'cta')),
  eyebrow text,
  heading text,
  body text,
  cta_label text,
  cta_href text,
  sort integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, key)
);

CREATE INDEX IF NOT EXISTS idx_content_sections_page ON public.content_sections(page_id, sort);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  label text NOT NULL,
  group_name text NOT NULL DEFAULT 'General',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.content_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS content_pages_touch ON public.content_pages;
CREATE TRIGGER content_pages_touch BEFORE INSERT OR UPDATE ON public.content_pages
FOR EACH ROW EXECUTE FUNCTION public.content_touch();

DROP TRIGGER IF EXISTS content_sections_touch ON public.content_sections;
CREATE TRIGGER content_sections_touch BEFORE INSERT OR UPDATE ON public.content_sections
FOR EACH ROW EXECUTE FUNCTION public.content_touch();

DROP TRIGGER IF EXISTS platform_settings_touch ON public.platform_settings;
CREATE TRIGGER platform_settings_touch BEFORE INSERT OR UPDATE ON public.platform_settings
FOR EACH ROW EXECUTE FUNCTION public.content_touch();

-- Pages and sections are public when published/enabled, and only admins may write.
ALTER TABLE public.content_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_pages FROM anon;
GRANT SELECT ON public.content_pages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_pages TO authenticated;
GRANT ALL ON public.content_pages TO service_role;

DROP POLICY IF EXISTS "public reads published pages" ON public.content_pages;
CREATE POLICY "public reads published pages" ON public.content_pages FOR SELECT TO anon, authenticated
USING (published OR public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin writes pages" ON public.content_pages;
CREATE POLICY "admin writes pages" ON public.content_pages FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin updates pages" ON public.content_pages;
CREATE POLICY "admin updates pages" ON public.content_pages FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'))
WITH CHECK (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin deletes pages" ON public.content_pages;
CREATE POLICY "admin deletes pages" ON public.content_pages FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

ALTER TABLE public.content_sections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_sections FROM anon;
GRANT SELECT ON public.content_sections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_sections TO authenticated;
GRANT ALL ON public.content_sections TO service_role;

DROP POLICY IF EXISTS "public reads enabled sections" ON public.content_sections;
CREATE POLICY "public reads enabled sections" ON public.content_sections FOR SELECT TO anon, authenticated
USING (
  public.has_role(auth.uid(), 'system_admin')
  OR (enabled AND EXISTS (
    SELECT 1 FROM public.content_pages p WHERE p.id = content_sections.page_id AND p.published
  ))
);

DROP POLICY IF EXISTS "admin writes sections" ON public.content_sections;
CREATE POLICY "admin writes sections" ON public.content_sections FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin updates sections" ON public.content_sections;
CREATE POLICY "admin updates sections" ON public.content_sections FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'))
WITH CHECK (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin deletes sections" ON public.content_sections;
CREATE POLICY "admin deletes sections" ON public.content_sections FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_settings FROM anon;
GRANT SELECT ON public.platform_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;

DROP POLICY IF EXISTS "anyone reads settings" ON public.platform_settings;
CREATE POLICY "anyone reads settings" ON public.platform_settings FOR SELECT TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "admin writes settings" ON public.platform_settings;
CREATE POLICY "admin writes settings" ON public.platform_settings FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin updates settings" ON public.platform_settings;
CREATE POLICY "admin updates settings" ON public.platform_settings FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'))
WITH CHECK (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin deletes settings" ON public.platform_settings;
CREATE POLICY "admin deletes settings" ON public.platform_settings FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

-- 3. Seed the pages ----------------------------------------------------------------
-- Re-running this migration never overwrites an admin edit: both inserts are DO NOTHING.

INSERT INTO public.content_pages (slug, title, group_name, nav_label, nav_location, summary, sort, published) VALUES
  ('home', 'Home page', 'Landing', 'Home', 'none',
   'Hero, feature cards and sign-up prompts on the public landing page.', 0, true),
  ('privacy-policy', 'Privacy Policy', 'Legal', 'Privacy Policy', 'footer',
   'What 9Ja Wedding Planner collects, who can see it, and the rights you have under the Nigeria Data Protection Act.', 10, true),
  ('terms-of-service', 'Terms of Service', 'Legal', 'Terms of Service', 'footer',
   'The rules for using the platform as a couple, event planner or vendor.', 20, true),
  ('cookie-policy', 'Cookie Policy', 'Legal', 'Cookie Policy', 'footer',
   'The cookies and local storage the platform needs to keep you signed in.', 30, true),
  ('payment-and-refund-policy', 'Payment & Refund Policy', 'Legal', 'Payment & Refund Policy', 'footer',
   'How booking payments are recorded, how the 50/30/20 split works, and who handles refunds.', 40, true),
  ('vendor-terms', 'Vendor Terms', 'Legal', 'Vendor Terms', 'footer',
   'Listing accuracy, verification, response times and contact privacy for vendors.', 50, true),
  ('data-protection', 'Data Protection Notice', 'Legal', 'Data Protection Notice', 'footer',
   'The platform''s NDPA 2023 notice: lawful basis, retention, hosting and how to raise a concern.', 60, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.content_sections (page_id, key, kind, eyebrow, heading, body, cta_label, cta_href, sort)
SELECT p.id, s.k, s.kind, s.eyebrow, s.heading, s.body, s.cta_label, s.cta_href, s.sort
FROM public.content_pages p
JOIN (VALUES
  -- Landing -------------------------------------------------------------------------
  ('home', 'hero', 'hero', $q$Traditional · White · Both$q$,
   $q$Plan Your Nigerian Wedding Smarter.$q$,
   $q$Plan your wedding, manage your budget, discover the right vendors, and organize your big day from one intelligent platform.$q$,
   $q$PLAN MY WEDDING$q$, $q$/register/couple$q$, 10),
  ('home', 'features', 'features', NULL,
   $q$Everything for the big day$q$,
   $q$AI wedding plan | Get a planning overview, estimated budget, timeline and checklist built from your own details.
Budget tracker | Track estimates, actual costs, payments and balances in naira.
Find vendors | Search approved caterers, MCs, makeup artists, event planners and more by city and state.
Stay organised | Checklist, guest list, wedding team and booking requests — one plan at a time.$q$,
   NULL, NULL, 20),
  ('home', 'join', 'cards', NULL,
   $q$Three ways to join$q$,
   $q$For couples | Create a wedding plan, get AI guidance, track spending and request bookings from vendors. | Plan my wedding | /register/couple
For event planners | Run whole weddings for clients with multi-client plans, budgets and handover codes. | Join as an event planner | /register/planner
For vendors | Showcase your services to couples planning across Nigeria and manage booking requests. | List my business | /register/vendor$q$,
   NULL, NULL, 30),
  ('home', 'closing', 'cta', $q$No spreadsheets, no lost numbers$q$,
   $q$One plan for the budget, the running order and every vendor.$q$,
   $q$9Ja Wedding Planner records your plans, bookings and payment milestones. Money moves directly between you and your vendors — the platform never holds or releases funds.$q$,
   $q$Start a wedding plan$q$, $q$/register/couple$q$, 40),

  -- Privacy -------------------------------------------------------------------------
  ('privacy-policy', 'who-we-are', 'text', NULL, $q$Who we are$q$,
   $q$9Ja Wedding Planner is a wedding planning platform for couples, event planners and vendors in Nigeria. For the purposes of the Nigeria Data Protection Act 2023 (NDPA), the platform is the data controller for account and plan data.
Questions about this policy, or a request about your data, go to 9jaweddingplanner@gmail.com.$q$, NULL, NULL, 10),
  ('privacy-policy', 'what-we-collect', 'text', NULL, $q$What we collect$q$,
   $q$- Account details: your name, email address, phone number, city and state, and the role you signed up with.
- Wedding plan data: couple names, dates, venue, guest counts, budget lines, checklist, guest list, wedding team, aso ebi records and the day-of timeline.
- Booking and payment records: the vendor, service, agreed fee, requested date and every milestone you record.
- Messages and images you send inside a booking, including uploaded inspiration images.
- Vendor profile details: business name, categories, service areas, description, social links, price guide and payout account.
- Technical data needed to keep you signed in, such as session cookies and the pages you request.$q$,
   NULL, NULL, 20),
  ('privacy-policy', 'how-we-use-it', 'text', NULL, $q$How we use your data$q$,
   $q$We use plan and booking data to run the features you asked for: generating your AI planning overview, showing your budget and running order, sending booking and appointment notifications, and letting the couple, planner and vendor coordinate on one record.
We use vendor profile data to verify businesses and show them in search. We use aggregate counts, never individual plans, to understand which features are used.
We do not sell personal data and we do not use plan data for advertising.$q$, NULL, NULL, 30),
  ('privacy-policy', 'who-can-see-what', 'text', NULL, $q$Who can see your information$q$,
   $q$- A wedding plan is visible to the account that created it, a linked couple account and the assigned event planner.
- A booking is visible to its couple/planner side and the booked vendor. Messages belong to that booking.
- Platform administrators can read plans, bookings and vendor records to moderate the platform, approve vendors and resolve disputes.
- Public vendor pages show the business name, categories, service areas, description and social links. Vendor phone numbers are not public. They are readable only by the vendor, platform administrators, and the couple or planner who has an actual booking with that vendor.
- Saved vendors do not reveal a phone number. Only a booking does.$q$, NULL, NULL, 40),
  ('privacy-policy', 'retention-and-rights', 'text', NULL, $q$Retention and your rights$q$,
   $q$We keep plan, booking and payment records while your account is active and afterwards for as long as needed to resolve disputes and meet record-keeping obligations.
Under the NDPA you can ask for a copy of your data, correct it, or ask for it to be deleted. Deleting a wedding plan also deletes its bookings, payments, messages, guests and timeline. Records that a vendor must keep for a completed job may be retained by that vendor.
Email 9jaweddingplanner@gmail.com and we will respond within 30 days.$q$, NULL, NULL, 50),
  ('privacy-policy', 'cookies', 'text', NULL, $q$Cookies and local storage$q$,
   $q$The platform uses a session cookie to keep you signed in, and browser storage for small interface preferences such as your last used filters.
There are no advertising or cross-site tracking cookies. See the Cookie Policy for the full list.$q$, NULL, NULL, 60),

  -- Terms ---------------------------------------------------------------------------
  ('terms-of-service', 'acceptance', 'text', NULL, $q$Using the platform$q$,
   $q$By creating an account you agree to these terms and to the Privacy Policy. If you use 9Ja Wedding Planner for a business, you confirm you are allowed to act for that business.
You need an accurate email address and, for vendors, a real business you are authorised to represent. One account can hold both a couple workspace and a business workspace.$q$, NULL, NULL, 10),
  ('terms-of-service', 'plans-and-bookings', 'text', NULL, $q$Plans, bookings and confirmations$q$,
   $q$A wedding plan belongs to the account that created it. Handing a plan to a couple uses a one-time access code; only claim a code you were given by your planner.
A booking request is not a contract until the vendor confirms it. The vendor may confirm, decline or ask to reschedule. Either side may cancel within the status rules shown in the app, and the other side is notified.
The platform records what the couple, planner and vendor enter. It does not negotiate, witness or enforce the agreement between them.$q$, NULL, NULL, 20),
  ('terms-of-service', 'payments', 'text', NULL, $q$Payments are recorded, not held$q$,
   $q$9Ja Wedding Planner is not a bank, a payment processor or an escrow service. It never collects, holds, releases or refunds money.
Agreed fees and payment milestones are a record of what the parties agreed. Couples pay vendors directly by bank transfer to the account the vendor publishes, and either side records the payment so the balance stays accurate.
The 50/30/20 milestone split is a template the parties may use or replace. It does not create a right to a refund from the platform.$q$, NULL, NULL, 30),
  ('terms-of-service', 'vendor-conduct', 'text', NULL, $q$Vendors and verification$q$,
   $q$Vendors must describe their services accurately, keep their availability current, and respond to requests honestly.
A verified badge means the platform matched a public social or business profile to the listing. It is not a guarantee of quality, solvency or delivery. Couples should still agree deliverables in writing.
Vendors must not move a booking off the platform to avoid the record, and must not ask couples to pay a platform fee that does not exist.$q$, NULL, NULL, 40),
  ('terms-of-service', 'acceptable-use', 'text', NULL, $q$Acceptable use$q$,
   $q$Do not upload unlawful content, impersonate another business, scrape vendor data, attempt to access another wedding's records, or use the platform to harass anyone.
The AI planner gives planning suggestions, not legal, financial or safety advice. Check prices, permits and contracts yourself.
We may suspend an account that breaks these rules, and will tell you why.$q$, NULL, NULL, 50),
  ('terms-of-service', 'liability-and-law', 'text', NULL, $q$Liability and governing law$q$,
   $q$The platform is provided as it is. To the extent the law allows, we are not liable for a vendor's failure to deliver, for money paid directly between users, or for indirect losses.
Nothing here limits rights you have under Nigerian consumer law.
These terms are governed by the laws of the Federal Republic of Nigeria, and the courts of Lagos State have jurisdiction.$q$, NULL, NULL, 60),

  -- Cookies ------------------------------------------------------------------------
  ('cookie-policy', 'what-cookies', 'text', NULL, $q$What a cookie is$q$,
   $q$A cookie is a small file a site stores in your browser. 9Ja Wedding Planner uses as few as possible, and none for advertising.$q$, NULL, NULL, 10),
  ('cookie-policy', 'essential', 'text', NULL, $q$Essential cookies$q$,
   $q$- Session cookie: keeps you signed in and lets your browser prove who you are on each request. Without it the dashboard cannot load.
- Security storage: remembers the sign-in session so you are not asked for your password on every page.$q$, NULL, NULL, 20),
  ('cookie-policy', 'preferences', 'text', NULL, $q$Preference storage$q$,
   $q$Your browser may hold small values such as the last vendor filter you used, or a dismissed banner. These stay on your device and are not sent to other sites.$q$, NULL, NULL, 30),
  ('cookie-policy', 'third-party', 'text', NULL, $q$Third parties$q$,
   $q$Sign-in and database hosting are provided by our infrastructure providers, who set only the cookies needed to serve the request. Embedded social links open in a new tab and are governed by that site's own cookie policy.$q$, NULL, NULL, 40),
  ('cookie-policy', 'managing', 'text', NULL, $q$Managing cookies$q$,
   $q$You can clear or block cookies in your browser settings. Blocking the essential session cookie signs you out and stops the dashboard from working.
Questions? Email 9jaweddingplanner@gmail.com.$q$, NULL, NULL, 50),

  -- Payments -----------------------------------------------------------------------
  ('payment-and-refund-policy', 'how-payments-work', 'text', NULL, $q$How payments work$q$,
   $q$Every booking can carry a payment schedule: a deposit, one or more milestones, and a balance. Each line has an amount due, a due date and an amount received.
The amounts are recorded by the couple, planner and vendor. Money is transferred directly between them, usually by Nigerian bank transfer to the account on the vendor's profile. The platform does not touch the money.$q$, NULL, NULL, 10),
  ('payment-and-refund-policy', 'milestone-split', 'text', NULL, $q$The 50/30/20 split$q$,
   $q$One tap turns an agreed fee into the common Nigerian split:
- 50% procurement deposit, due today
- 30% progress payment, due 14 days before the wedding
- 20% completion balance, due on the wedding day
Rounding lands on the balance so the three always add up to the agreed fee exactly. Either side may replace the split with their own milestones. The schedule is a record, not a demand from the platform.$q$, NULL, NULL, 20),
  ('payment-and-refund-policy', 'refunds', 'text', NULL, $q$Refunds and cancellations$q$,
   $q$Refunds are agreed between the couple and the vendor, under whatever contract or deposit terms they accepted.
9Ja Wedding Planner cannot issue a refund because it never received the money. What the platform does is keep the record: the booking, the schedule, what was paid and what is outstanding, so a cancellation conversation starts from the same numbers on both sides.
If a booking is cancelled, mark it cancelled and settle the balance directly with the vendor.$q$, NULL, NULL, 30),
  ('payment-and-refund-policy', 'disputes', 'text', NULL, $q$Disputes$q$,
   $q$If you disagree about an amount, message the other side inside the booking first — that keeps the exchange attached to the record. A platform administrator can read the booking to help, but cannot order a payment.
Report suspected fraud to 9jaweddingplanner@gmail.com.$q$, NULL, NULL, 40),
  ('payment-and-refund-policy', 'platform-fees', 'text', NULL, $q$Platform fees$q$,
   $q$There is no platform fee on a booking today: no percentage, no service charge, no payout fee.
Any future paid plan or subscription will be announced in the app before it applies, and will never be deducted from a vendor's booking balance without a recorded agreement.$q$, NULL, NULL, 50),

  -- Vendor terms -------------------------------------------------------------------
  ('vendor-terms', 'listing-accuracy', 'text', NULL, $q$Your listing$q$,
   $q$Keep the business name, categories, service areas, description, price guide and services accurate. Only list services you can actually deliver on the date you accept.
You may list three categories. Event Planners are onboarded separately and always carry the Event Planner category.$q$, NULL, NULL, 10),
  ('vendor-terms', 'verification', 'text', NULL, $q$Verification$q$,
   $q$A new profile stays pending until it is verified. Adding a recognised Instagram, TikTok, Facebook or Eloity link starts an automatic check that normally completes in about 40 seconds. Profiles without a recognised link are reviewed by an administrator.
Verification confirms the business identity, not the quality of the work. If a listing is declined you can correct it and it will be reviewed again.$q$, NULL, NULL, 20),
  ('vendor-terms', 'contact-privacy', 'text', NULL, $q$Contact details stay private$q$,
   $q$Your phone number is not shown on your public profile and cannot be read through the public API. It is available to you, to platform administrators, and to a couple or planner who has a booking with you.
Keep booking conversation in the booking messages so both sides have the record. Your payout account is visible only to you, administrators, and couples who have booked you.$q$, NULL, NULL, 30),
  ('vendor-terms', 'bookings-and-payouts', 'text', NULL, $q$Bookings and payouts$q$,
   $q$Respond to requests promptly, and confirm only work you can deliver. Use the status buttons rather than messaging to change a booking's state.
Couples pay you directly. Keep your payout account current so the printable package shows the right destination. The platform never holds your money and never deducts a fee from it.$q$, NULL, NULL, 40),
  ('vendor-terms', 'content-and-suspension', 'text', NULL, $q$Portfolio content and suspension$q$,
   $q$Only upload images you own or have permission to use. Portfolio images are stored privately and shown to signed-in visitors through short-lived links.
We may suspend a profile that misrepresents a business, ignores confirmed bookings, or breaks the acceptable use rules. You will be told the reason and can appeal by email.$q$, NULL, NULL, 50),

  -- Data protection ----------------------------------------------------------------
  ('data-protection', 'notice', 'text', NULL, $q$Nigeria Data Protection Act notice$q$,
   $q$This notice summarises how 9Ja Wedding Planner meets the NDPA 2023. It sits alongside the Privacy Policy, which describes the data in detail.$q$, NULL, NULL, 10),
  ('data-protection', 'lawful-basis', 'text', NULL, $q$Lawful basis$q$,
   $q$- Contract: account, plan, booking and payment records you ask us to keep.
- Legitimate interest: keeping the platform secure, verifying vendor businesses and preventing abuse.
- Consent: optional profile details and uploaded images you choose to add.
- Legal obligation: records we must retain for tax or dispute purposes.$q$, NULL, NULL, 20),
  ('data-protection', 'hosting', 'text', NULL, $q$Where data is stored$q$,
   $q$Data is held in managed Postgres and object storage run by our infrastructure providers, protected by row-level security so one wedding's records are not readable from another account.
Some providers process data outside Nigeria. Transfers rely on the provider's contractual safeguards, and only the minimum data needed to run the service is stored.$q$, NULL, NULL, 30),
  ('data-protection', 'breach-and-contact', 'text', NULL, $q$Breaches and concerns$q$,
   $q$If a breach affects personal data we will notify the Nigeria Data Protection Commission and affected users without undue delay, describing what happened and what to do.
Raise a concern or request with 9jaweddingplanner@gmail.com first. If you are not satisfied you may complain to the Nigeria Data Protection Commission.$q$, NULL, NULL, 40)
) AS s(slug, k, kind, eyebrow, heading, body, cta_label, cta_href, sort) ON s.slug = p.slug
ON CONFLICT (page_id, key) DO NOTHING;

INSERT INTO public.platform_settings (key, value, label, group_name) VALUES
  ('site.support_email', to_jsonb('9jaweddingplanner@gmail.com'::text), 'Support email', 'Contact'),
  ('site.support_hours', to_jsonb('Mon – Sat, 8:00 AM – 6:00 PM WAT'::text), 'Support hours', 'Contact'),
  ('site.tagline', to_jsonb('Plan your Nigerian wedding smarter — budget, vendors and every detail in one place.'::text), 'Footer tagline', 'Brand'),
  ('site.footer_note', to_jsonb('9Ja Wedding Planner records your plans, bookings and payment milestones. Money moves directly between you and your vendors — the platform never holds or releases funds.'::text), 'Footer legal note', 'Legal'),
  ('legal.last_updated', to_jsonb('2 December 2026'::text), 'Legal pages last updated', 'Legal')
ON CONFLICT (key) DO NOTHING;
