-- Platform operations: due reminders, data rights, rate limits, free-tier caps,
-- error reports, installable push, vendor link checks and storage quotas.
--
-- Every table here is either read-only to its owner or sealed (no client policy at all).
-- Writes that must be trusted run through SECURITY DEFINER functions, matching the rest of
-- the schema. The platform still never holds or releases money.

-- 1. Rate limits ----------------------------------------------------------------------
-- One counter table behind `rate_limit_hit()`. A caller may only raise its own counter
-- (the subject defaults to `auth.uid()`), so one account cannot spend another's budget.

CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id bigserial PRIMARY KEY,
  bucket text NOT NULL,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rate_limit_events_lookup
  ON public.rate_limit_events (bucket, subject, created_at DESC);

ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rate_limit_events FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.rate_limit_hit(
  _bucket text,
  _subject text,
  _max integer,
  _window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  subject text := nullif(btrim(coalesce(_subject, '')), '');
  used int;
BEGIN
  IF _bucket IS NULL OR btrim(_bucket) = '' THEN
    RAISE EXCEPTION 'A rate limit needs a bucket name';
  END IF;
  IF _max <= 0 OR _window_seconds <= 0 THEN
    RAISE EXCEPTION 'Invalid rate limit';
  END IF;

  IF subject IS NULL THEN
    subject := coalesce(auth.uid()::text, 'anonymous');
  END IF;

  SELECT count(*) INTO used
    FROM public.rate_limit_events e
   WHERE e.bucket = _bucket
     AND e.subject = subject
     AND e.created_at > now() - make_interval(secs => _window_seconds);

  IF used >= _max THEN
    RETURN false;
  END IF;

  INSERT INTO public.rate_limit_events (bucket, subject) VALUES (_bucket, subject);
  DELETE FROM public.rate_limit_events WHERE created_at < now() - interval '2 days';
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.rate_limit_hit(text, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, text, integer, integer) TO anon, authenticated, service_role;

-- Invitation previews are public by design (the invited person has no account yet), so the
-- limit is per token rather than per account: a token can be opened 30 times an hour.
CREATE OR REPLACE FUNCTION public.admin_invitation_preview_limited(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.rate_limit_hit('admin-invite-preview', md5(coalesce(_token, '')), 30, 3600) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Too many invitation checks from this link. Try again later.');
  END IF;
  RETURN public.get_admin_invitation_preview(_token);
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_invitation_preview_limited(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_invitation_preview_limited(text) TO anon, authenticated, service_role;

-- 2. Due reminders --------------------------------------------------------------------
-- A scheduled sweep, not a browser action: the couple and the vendor both get an in-app
-- notification and a queued email for a milestone that is close or late, and for an
-- appointment in the next day. The dedupe key carries the date, so each milestone and each
-- appointment is reminded once.

ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_kind_check;
ALTER TABLE public.email_outbox
  ADD CONSTRAINT email_outbox_kind_check
  CHECK (kind IN ('booking', 'cancellation', 'appointment', 'message', 'vendor', 'plan', 'payment', 'appointment_reminder'));

-- Who to reach on a booking, with no caller check. Only the sweep and the participant
-- function use it; it is revoked from every client role.
CREATE OR REPLACE FUNCTION public.booking_recipients(_booking uuid)
RETURNS TABLE (user_id uuid, email text, full_name text, side text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH parties AS (
    SELECT b.client_id AS uid, 'couple'::text AS side FROM public.bookings b WHERE b.id = _booking
    UNION ALL
    SELECT v.user_id, 'vendor' FROM public.bookings b JOIN public.vendors v ON v.id = b.vendor_id WHERE b.id = _booking
    UNION ALL
    SELECT pv.user_id, 'planner' FROM public.bookings b
      JOIN public.wedding_plans wp ON wp.id = b.plan_id
      JOIN public.vendors pv ON pv.id = wp.planner_id
     WHERE b.id = _booking
    UNION ALL
    SELECT wp.user_id, 'couple' FROM public.bookings b
      JOIN public.wedding_plans wp ON wp.id = b.plan_id
     WHERE b.id = _booking
    UNION ALL
    SELECT wp.couple_user_id, 'couple' FROM public.bookings b
      JOIN public.wedding_plans wp ON wp.id = b.plan_id
     WHERE b.id = _booking AND wp.couple_user_id IS NOT NULL
  ), unique_parties AS (
    SELECT DISTINCT ON (p.uid) p.uid, p.side FROM parties p WHERE p.uid IS NOT NULL ORDER BY p.uid, p.side
  )
  SELECT u.uid, coalesce(pr.email::text, ''), coalesce(pr.full_name, ''), u.side
    FROM unique_parties u
    JOIN auth.users pr ON pr.id = u.uid;
$$;
REVOKE EXECUTE ON FUNCTION public.booking_recipients(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_recipients(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.send_due_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  queued int := 0;
  rec record;
  who record;
  subject text;
  body text;
  key text;
BEGIN
  -- (a) Milestones that are close or late. Anything fully paid is left alone.
  FOR rec IN
    SELECT p.id AS payment_id, p.label, p.amount, p.paid, p.due_date,
           b.id AS booking_id, b.plan_id, b.service, b.couple_names,
           v.business_name AS vendor_name,
           CASE WHEN p.due_date < current_date THEN 'late' ELSE 'soon' END AS state
      FROM public.booking_payments p
      JOIN public.bookings b ON b.id = p.booking_id
      JOIN public.vendors v ON v.id = b.vendor_id
     WHERE p.due_date IS NOT NULL
       AND p.paid < p.amount
       AND b.status NOT IN ('CANCELLED', 'DECLINED')
       AND (
         (p.due_date < current_date AND p.due_date >= current_date - 30)
         OR (p.due_date >= current_date AND p.due_date <= current_date + 3)
       )
  LOOP
    key := 'pay-' || rec.state || ':' || rec.payment_id || ':' || rec.due_date;
    subject := CASE WHEN rec.state = 'late'
      THEN 'Payment due — ' || rec.label || ' for ' || coalesce(rec.couple_names, 'your wedding')
      ELSE 'Payment coming up — ' || rec.label || ' for ' || coalesce(rec.couple_names, 'your wedding')
    END;
    body := CASE WHEN rec.state = 'late'
        THEN 'A milestone is past its due date.'
        ELSE 'A milestone is due in the next few days.'
      END
      || E'\n\nBooking: ' || coalesce(rec.service, 'your booking') || ' with ' || rec.vendor_name
      || E'\nMilestone: ' || rec.label
      || E'\nDue: ' || to_char(rec.due_date, 'DD Mon YYYY')
      || E'\nOutstanding: NGN ' || to_char(rec.amount - rec.paid, 'FM999G999G999G999')
      || E'\n\nMoney moves directly between the couple and the vendor — the platform never holds or releases funds.';

    FOR who IN SELECT * FROM public.booking_recipients(rec.booking_id) LOOP
      IF who.email LIKE '%@%' THEN
        INSERT INTO public.email_outbox (recipient_id, sent_by, booking_id, kind, dedupe_key, to_email, subject, body, link, status)
        VALUES (who.user_id, NULL, rec.booking_id, 'payment', key || ':' || who.user_id, who.email, subject, body,
                CASE WHEN who.side = 'vendor' THEN '/vendor?tab=payments' ELSE '/plans/' || rec.plan_id || '/bookings' END,
                'queued')
        ON CONFLICT (dedupe_key) DO NOTHING;
        IF FOUND THEN queued := queued + 1; END IF;
      END IF;
      INSERT INTO public.notifications (user_id, kind, title, body, link, dedupe_key)
      VALUES (
        who.user_id, 'payment',
        CASE WHEN rec.state = 'late' THEN 'Payment overdue' ELSE 'Payment coming up' END,
        rec.label || ' · due ' || to_char(rec.due_date, 'DD Mon YYYY'),
        CASE WHEN who.side = 'vendor' THEN '/vendor?tab=payments' ELSE '/plans/' || rec.plan_id || '/bookings' END,
        key || ':' || who.user_id
      ) ON CONFLICT (user_id, dedupe_key) DO NOTHING;
    END LOOP;
  END LOOP;

  -- (b) Appointments in the next 24 hours that are still on the calendar.
  FOR rec IN
    SELECT a.id AS appointment_id, a.starts_at, a.type, a.location,
           b.id AS booking_id, b.plan_id, b.service, b.couple_names,
           v.business_name AS vendor_name
      FROM public.appointments a
      JOIN public.bookings b ON b.id = a.booking_id
      JOIN public.vendors v ON v.id = b.vendor_id
     WHERE a.status IN ('scheduled', 'rescheduled')
       AND a.starts_at > now()
       AND a.starts_at <= now() + interval '24 hours'
  LOOP
    key := 'appt-soon:' || rec.appointment_id || ':' || rec.starts_at;
    subject := 'Appointment soon — ' || rec.type || ' with ' || rec.vendor_name;
    body := 'You have an appointment in the next 24 hours.'
      || E'\n\nBooking: ' || coalesce(rec.service, 'your booking')
      || E'\nType: ' || rec.type
      || E'\nWhen: ' || to_char(rec.starts_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY HH24:MI') || ' (Lagos time)'
      || CASE WHEN rec.location IS NOT NULL THEN E'\nWhere: ' || rec.location ELSE '' END
      || E'\n\nOpen it here:';

    FOR who IN SELECT * FROM public.booking_recipients(rec.booking_id) LOOP
      IF who.email LIKE '%@%' THEN
        INSERT INTO public.email_outbox (recipient_id, sent_by, booking_id, kind, dedupe_key, to_email, subject, body, link, status)
        VALUES (who.user_id, NULL, rec.booking_id, 'appointment_reminder', key || ':' || who.user_id, who.email, subject, body,
                CASE WHEN who.side = 'vendor' THEN '/vendor?tab=calendar' ELSE '/plans/' || rec.plan_id || '/calendar' END,
                'queued')
        ON CONFLICT (dedupe_key) DO NOTHING;
        IF FOUND THEN queued := queued + 1; END IF;
      END IF;
      INSERT INTO public.notifications (user_id, kind, title, body, link, dedupe_key)
      VALUES (
        who.user_id, 'appointment', 'Appointment soon',
        rec.type || ' · ' || to_char(rec.starts_at AT TIME ZONE 'Africa/Lagos', 'DD Mon HH24:MI'),
        CASE WHEN who.side = 'vendor' THEN '/vendor?tab=calendar' ELSE '/plans/' || rec.plan_id || '/calendar' END,
        key || ':' || who.user_id
      ) ON CONFLICT (user_id, dedupe_key) DO NOTHING;
    END LOOP;
  END LOOP;

  RETURN queued;
END $$;

REVOKE EXECUTE ON FUNCTION public.send_due_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_due_reminders() TO service_role;

-- The sweep runs itself when the deployment has pg_cron. Without it, `/api/public/cron`
-- (or any scheduler) can call `send_due_reminders()` with the service-role key.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('9ja-due-reminders', '17 * * * *', $cron$SELECT public.send_due_reminders()$cron$);
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron is not available; schedule send_due_reminders() externally';
END $$;

-- 3. Data rights ----------------------------------------------------------------------
-- Nigeria's Data Protection Act gives an account holder a copy of their data and the right
-- to have it erased. Both are definer functions over the caller's own rows.

CREATE OR REPLACE FUNCTION public.export_my_data()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to download your data';
  END IF;

  RETURN jsonb_build_object(
    'exported_at', now(),
    'account', (SELECT to_jsonb(u) - 'encrypted_password' - 'confirmation_token' - 'recovery_token'
                  FROM auth.users u WHERE u.id = uid),
    'profile', (SELECT to_jsonb(p) FROM public.profiles p WHERE p.id = uid),
    'roles', (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM public.user_roles r WHERE r.user_id = uid),
    'wedding_plans', (
      SELECT coalesce(jsonb_agg(to_jsonb(w)), '[]'::jsonb)
        FROM public.wedding_plans w
       WHERE w.user_id = uid OR w.couple_user_id = uid
          OR w.planner_id IN (SELECT v.id FROM public.vendors v WHERE v.user_id = uid)
    ),
    'bookings', (
      SELECT coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb)
        FROM public.bookings b
       WHERE b.client_id = uid
          OR b.plan_id IN (SELECT w.id FROM public.wedding_plans w WHERE w.user_id = uid OR w.couple_user_id = uid)
          OR b.vendor_id IN (SELECT v.id FROM public.vendors v WHERE v.user_id = uid)
    ),
    'vendor_profile', (SELECT to_jsonb(v) FROM public.vendors v WHERE v.user_id = uid),
    'entitlements', (
      SELECT coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) FROM public.user_entitlements e WHERE e.user_id = uid
    ),
    'payments', (
      SELECT coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) FROM public.payment_intents i WHERE i.user_id = uid
    ),
    'notifications', (
      SELECT coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb)
        FROM (SELECT * FROM public.notifications WHERE user_id = uid ORDER BY created_at DESC LIMIT 200) n
    ),
    'messages_sent', (
      SELECT coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb)
        FROM (SELECT * FROM public.booking_messages WHERE sender_id = uid ORDER BY created_at DESC LIMIT 500) m
    ),
    'emails_sent_to_me', (
      SELECT coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb)
        FROM (SELECT * FROM public.email_outbox WHERE recipient_id = uid ORDER BY created_at DESC LIMIT 500) o
    )
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.export_my_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_my_data() TO authenticated, service_role;

-- Erase the account. The last administrator cannot do this, so the platform can never be
-- left with nobody who can administer it.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  admins int;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to close your account';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = uid AND role = 'system_admin') THEN
    SELECT count(*) INTO admins FROM public.user_roles WHERE role = 'system_admin';
    IF admins <= 1 THEN
      RAISE EXCEPTION 'You are the last administrator. Grant the role to another account before you close this one.';
    END IF;
  END IF;

  BEGIN
    -- Plans the account owns take their budgets, guests, timeline and bookings with them.
    DELETE FROM public.wedding_plans WHERE user_id = uid OR couple_user_id = uid;
    DELETE FROM public.vendors WHERE user_id = uid;
    DELETE FROM auth.users WHERE id = uid;
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Some records still belong to another account. Contact 9jaweddingplanner@gmail.com so we can close this account safely.';
  END;

  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated, service_role;

-- 4. Free-tier caps -------------------------------------------------------------------
-- The advertised limits are now enforced in the database, not just described in copy:
--   - a free vendor holds at most 3 unanswered booking requests; answering one frees a slot,
--     and Vendor Pro removes the cap;
--   - a free portfolio holds at most 15 images in total; Vendor Pro keeps its 20-per-post
--     limit with no total cap.

CREATE OR REPLACE FUNCTION public.bookings_inquiry_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner uuid;
  pro boolean;
  waiting int;
BEGIN
  SELECT v.user_id, public.has_vendor_pro(v.user_id) INTO owner, pro
    FROM public.vendors v WHERE v.id = NEW.vendor_id;

  IF coalesce(pro, false) THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO waiting
    FROM public.bookings b
   WHERE b.vendor_id = NEW.vendor_id
     AND b.status = 'PENDING_VENDOR_CONFIRMATION';

  IF waiting >= 3 THEN
    RAISE EXCEPTION 'This vendor already has 3 unanswered booking requests. Vendor Pro removes that limit.';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS bookings_inquiry_cap ON public.bookings;
CREATE TRIGGER bookings_inquiry_cap
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.bookings_inquiry_cap();

CREATE OR REPLACE FUNCTION public.portfolio_total_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner uuid;
  pro boolean;
  used int;
BEGIN
  SELECT v.user_id, public.has_vendor_pro(v.user_id) INTO owner, pro
    FROM public.vendors v WHERE v.id = NEW.vendor_id;

  IF coalesce(pro, false) THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(sum(cardinality(p.images)), 0) INTO used
    FROM public.portfolio_posts p
   WHERE p.vendor_id = NEW.vendor_id
     AND (TG_OP = 'INSERT' OR p.id <> NEW.id);

  IF used + cardinality(NEW.images) > 15 THEN
    RAISE EXCEPTION 'A free portfolio holds 15 images in total. Vendor Pro removes the total limit.';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS portfolio_total_limit ON public.portfolio_posts;
CREATE TRIGGER portfolio_total_limit
  BEFORE INSERT OR UPDATE ON public.portfolio_posts
  FOR EACH ROW EXECUTE FUNCTION public.portfolio_total_limit();

-- 5. Error reports --------------------------------------------------------------------
-- A crash the user saw, stored where an administrator can read it. The report may carry a
-- signed-in account, and never a password or a token (the client sends no request bodies).

CREATE TABLE IF NOT EXISTS public.error_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  boundary text NOT NULL DEFAULT 'app',
  message text NOT NULL,
  detail text,
  url text,
  user_agent text,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS error_reports_created_idx ON public.error_reports (created_at DESC);

GRANT SELECT, INSERT ON public.error_reports TO authenticated;
GRANT ALL ON public.error_reports TO service_role;
ALTER TABLE public.error_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "report my own error" ON public.error_reports;
CREATE POLICY "report my own error" ON public.error_reports
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "admins read error reports" ON public.error_reports;
CREATE POLICY "admins read error reports" ON public.error_reports
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'system_admin'));

-- 6. Installable push -----------------------------------------------------------------
-- A browser subscription per device. The account owns its rows; only the service role can
-- read across accounts to dispatch. `push_deliveries` stops a notification going twice.

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "own push subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.push_deliveries (
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  error text,
  PRIMARY KEY (notification_id, endpoint)
);
REVOKE ALL ON public.push_deliveries FROM anon, authenticated;
GRANT ALL ON public.push_deliveries TO service_role;
ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;

-- 7. Vendor link checks ---------------------------------------------------------------
-- The Verified badge should not rest on a link that never loaded. A server-side check
-- records the last result per link; the table is read by the owner and admins, written
-- only through the function below.

CREATE TABLE IF NOT EXISTS public.vendor_link_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  url text NOT NULL,
  reachable boolean NOT NULL,
  status_code integer,
  checked_at timestamptz NOT NULL DEFAULT now(),
  checked_by uuid,
  CONSTRAINT vendor_link_checks_vendor_url_key UNIQUE (vendor_id, url)
);
CREATE INDEX IF NOT EXISTS vendor_link_checks_vendor_idx ON public.vendor_link_checks (vendor_id);

GRANT SELECT ON public.vendor_link_checks TO authenticated;
GRANT ALL ON public.vendor_link_checks TO service_role;
ALTER TABLE public.vendor_link_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vendor owner reads link checks" ON public.vendor_link_checks;
CREATE POLICY "vendor owner reads link checks" ON public.vendor_link_checks
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "admins read link checks" ON public.vendor_link_checks;
CREATE POLICY "admins read link checks" ON public.vendor_link_checks
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'system_admin'));

CREATE OR REPLACE FUNCTION public.record_vendor_link_checks(_vendor uuid, _results jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner uuid;
  row jsonb;
  saved int := 0;
BEGIN
  SELECT v.user_id INTO owner FROM public.vendors v WHERE v.id = _vendor;
  IF owner IS NULL THEN
    RAISE EXCEPTION 'That vendor was not found';
  END IF;
  IF owner <> auth.uid() AND NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'You can only check links on your own profile';
  END IF;
  IF _results IS NULL OR jsonb_typeof(_results) <> 'array' THEN
    RAISE EXCEPTION 'Expected a list of link results';
  END IF;

  FOR row IN SELECT * FROM jsonb_array_elements(_results) LIMIT 20 LOOP
    IF coalesce(row->>'url', '') !~ '^https?://' THEN
      CONTINUE;
    END IF;
    INSERT INTO public.vendor_link_checks (vendor_id, url, reachable, status_code, checked_at, checked_by)
    VALUES (_vendor, left(row->>'url', 400), coalesce((row->>'reachable')::boolean, false),
            nullif(row->>'status', '')::int, now(), auth.uid())
    ON CONFLICT (vendor_id, url) DO UPDATE
      SET reachable = excluded.reachable, status_code = excluded.status_code,
          checked_at = now(), checked_by = auth.uid();
    saved := saved + 1;
  END LOOP;

  RETURN saved;
END $$;

REVOKE EXECUTE ON FUNCTION public.record_vendor_link_checks(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_vendor_link_checks(uuid, jsonb) TO authenticated, service_role;

-- 8. Storage quotas -------------------------------------------------------------------
-- Uploads are the cost that grows by itself. One guard on `storage.objects` caps the file
-- size and the number of files per folder: 40 images per booking chat and 60 per vendor
-- portfolio, at 8 MB each. If the deployment does not let us replace a trigger on the
-- storage schema, the notice says so and the client checks still apply.

CREATE OR REPLACE FUNCTION public.storage_upload_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  segment text := split_part(NEW.name, '/', 1);
  bytes bigint := coalesce(nullif(NEW.metadata->>'size', '')::bigint, 0);
  used int;
  cap_files int;
BEGIN
  IF bytes > 8 * 1024 * 1024 THEN
    RAISE EXCEPTION 'Each file must be 8 MB or less';
  END IF;

  IF NEW.bucket_id = 'message-images' THEN
    cap_files := 40;
  ELSIF NEW.bucket_id = 'portfolio' THEN
    cap_files := 60;
  ELSE
    RETURN NEW;
  END IF;

  SELECT count(*) INTO used
    FROM storage.objects o
   WHERE o.bucket_id = NEW.bucket_id
     AND split_part(o.name, '/', 1) = segment;

  IF used >= cap_files THEN
    RAISE EXCEPTION 'This folder holds the maximum of % files. Delete an old one first.', cap_files;
  END IF;

  RETURN NEW;
END $$;

DO $$
BEGIN
  DROP TRIGGER IF EXISTS storage_upload_guard ON storage.objects;
  CREATE TRIGGER storage_upload_guard
    BEFORE INSERT ON storage.objects
    FOR EACH ROW EXECUTE FUNCTION public.storage_upload_guard();
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'No permission to guard storage.objects; the client-side quota checks still apply';
END $$;
