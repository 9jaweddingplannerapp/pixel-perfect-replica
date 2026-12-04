-- Admin governance and vendor outreach.
--
-- Three things land here:
--   1. `user_roles.granted_at`, so the admin team list can say when access was given.
--   2. Definer functions that grant and revoke `system_admin` by email, so adding an
--      administrator never needs a SQL migration and can never be done by a non-admin.
--   3. The outreach ledger (`client_outreach_logs`) and the daily caps that protect the
--      gateway balance: emails and SMS to external vendors are recorded per client and
--      counted from Lagos midnight (`lagos_day_start()`), and the message templates live in
--      `platform_settings` so an admin can edit the wording without a deploy.
--
-- The platform still does not hold funds and still does not send anything by itself: the
-- server functions call Resend / Termii with keys from the environment, and when a key is
-- missing the desk falls back to the one-tap WhatsApp and SMS links.

-- 1. When the role was granted. Existing rows cannot be dated honestly, so they take the
-- migration time and the desk labels them "before 3 December".
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS granted_at timestamptz NOT NULL DEFAULT now();

-- 2. Admin team management. Both functions are definer and checked against `has_role`, so
-- the browser never touches `auth.users` or `user_roles` directly.
CREATE OR REPLACE FUNCTION public.admin_list_admins()
RETURNS TABLE (user_id uuid, email text, full_name text, granted_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can view the admin team';
  END IF;

  RETURN QUERY
  SELECT r.user_id,
         coalesce(u.email::text, ''),
         coalesce(p.full_name, ''),
         r.granted_at
    FROM public.user_roles r
    JOIN auth.users u ON u.id = r.user_id
    LEFT JOIN public.profiles p ON p.id = r.user_id
   WHERE r.role = 'system_admin'
   ORDER BY r.granted_at, u.email;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_list_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_grant_admin_role(_email text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid;
  address text := lower(btrim(coalesce(_email, '')));
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can add an administrator';
  END IF;
  IF address = '' THEN
    RAISE EXCEPTION 'Enter the email address of the account to promote';
  END IF;

  SELECT u.id INTO target FROM auth.users u WHERE lower(u.email) = address;
  IF target IS NULL THEN
    RAISE EXCEPTION 'No account uses the email %', address;
  END IF;

  -- An existing administrator keeps their original grant date.
  INSERT INTO public.user_roles (user_id, role, granted_at)
  VALUES (target, 'system_admin', now())
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN target;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_grant_admin_role(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_admin_role(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_revoke_admin_role(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE changed integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can revoke administrator access';
  END IF;
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot revoke your own admin access';
  END IF;

  DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'system_admin';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed = 0 THEN
    RAISE EXCEPTION 'That account is not an administrator';
  END IF;
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_revoke_admin_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_admin_role(uuid) TO authenticated, service_role;

-- 3. Outreach ledger. One row per attempted message; only rows with status 'sent' count
-- against the daily cap, so a gateway outage does not burn a client's allowance.
CREATE TABLE IF NOT EXISTS public.client_outreach_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.wedding_plans(id) ON DELETE SET NULL,
  invite_id uuid REFERENCES public.external_vendor_invites(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
  recipient text NOT NULL,
  provider text,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'failed')),
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_outreach_logs_day_idx
  ON public.client_outreach_logs(client_id, channel, created_at);

ALTER TABLE public.client_outreach_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.client_outreach_logs FROM anon;
GRANT SELECT ON public.client_outreach_logs TO authenticated;
GRANT ALL ON public.client_outreach_logs TO service_role;

DROP POLICY IF EXISTS "own outreach logs" ON public.client_outreach_logs;
CREATE POLICY "own outreach logs" ON public.client_outreach_logs
  FOR SELECT TO authenticated USING (client_id = auth.uid());

DROP POLICY IF EXISTS "admins read outreach logs" ON public.client_outreach_logs;
CREATE POLICY "admins read outreach logs" ON public.client_outreach_logs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'system_admin'));

-- No INSERT/UPDATE/DELETE policy: rows are written only by `log_outreach()`, so a client
-- cannot fake usage or rewrite history.

-- The cap for a channel, read from `platform_settings` (JSON number or numeric string).
CREATE OR REPLACE FUNCTION public.outreach_daily_cap(_channel text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT NULLIF(btrim(value #>> '{}'), '')::int
       FROM public.platform_settings
      WHERE key = CASE WHEN _channel = 'email' THEN 'max_external_emails_per_day'
                       ELSE 'max_external_sms_per_day' END),
    CASE WHEN _channel = 'email' THEN 5 ELSE 10 END
  )
$$;

REVOKE ALL ON FUNCTION public.outreach_daily_cap(text) FROM PUBLIC;

-- What the sender has left today, so the desk can refuse before spending a credit.
CREATE OR REPLACE FUNCTION public.outreach_quota(_channel text)
RETURNS TABLE (used integer, cap integer, remaining integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  who uuid := auth.uid();
  channel_cap integer;
  sent integer;
BEGIN
  IF who IS NULL THEN
    RAISE EXCEPTION 'Sign in to send vendor inquiries';
  END IF;
  IF _channel NOT IN ('email', 'sms', 'whatsapp') THEN
    RAISE EXCEPTION 'Unknown channel: %', _channel;
  END IF;

  channel_cap := public.outreach_daily_cap(_channel);
  SELECT count(*) INTO sent
    FROM public.client_outreach_logs l
   WHERE l.client_id = who
     AND l.channel = _channel
     AND l.status = 'sent'
     AND l.created_at >= public.lagos_day_start();

  used := sent;
  cap := channel_cap;
  remaining := GREATEST(channel_cap - sent, 0);
  RETURN NEXT;
END $$;

REVOKE EXECUTE ON FUNCTION public.outreach_quota(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.outreach_quota(text) TO authenticated, service_role;

-- Record an attempt. A successful send over the cap is refused before it is logged; the
-- server function checks the quota first, and this is the second, atomic gate.
CREATE OR REPLACE FUNCTION public.log_outreach(
  _channel text,
  _recipient text,
  _plan uuid DEFAULT NULL,
  _invite uuid DEFAULT NULL,
  _provider text DEFAULT NULL,
  _status text DEFAULT 'sent',
  _detail text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  who uuid := auth.uid();
  channel_cap integer;
  sent integer;
  remaining integer;
BEGIN
  IF who IS NULL THEN
    RAISE EXCEPTION 'Sign in to send vendor inquiries';
  END IF;
  IF _channel NOT IN ('email', 'sms', 'whatsapp') THEN
    RAISE EXCEPTION 'Unknown channel: %', _channel;
  END IF;
  IF coalesce(btrim(_recipient), '') = '' THEN
    RAISE EXCEPTION 'A recipient is required';
  END IF;
  IF _status NOT IN ('sent', 'failed') THEN
    RAISE EXCEPTION 'Unknown outreach status: %', _status;
  END IF;

  channel_cap := public.outreach_daily_cap(_channel);
  SELECT count(*) INTO sent
    FROM public.client_outreach_logs l
   WHERE l.client_id = who
     AND l.channel = _channel
     AND l.status = 'sent'
     AND l.created_at >= public.lagos_day_start();

  IF _status = 'sent' AND sent >= channel_cap THEN
    RAISE EXCEPTION 'Daily % limit reached: % per client, resets at Lagos midnight.', _channel, channel_cap;
  END IF;

  INSERT INTO public.client_outreach_logs (client_id, plan_id, invite_id, channel, recipient, provider, status, detail)
  VALUES (who, _plan, _invite, _channel, btrim(_recipient), _provider, _status, left(_detail, 500));

  remaining := GREATEST(channel_cap - (sent + CASE WHEN _status = 'sent' THEN 1 ELSE 0 END), 0);
  RETURN remaining;
END $$;

REVOKE EXECUTE ON FUNCTION public.log_outreach(text, text, uuid, uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_outreach(text, text, uuid, uuid, text, text, text) TO authenticated, service_role;

-- 4. Editable wording and caps. Templates are plain text with {{placeholders}}; the desk
-- renders a live preview with sample data.
INSERT INTO public.platform_settings (key, value, label, group_name) VALUES
  ('max_external_emails_per_day', to_jsonb(5), 'Vendor emails per client per day', 'Outreach'),
  ('max_external_sms_per_day', to_jsonb(10), 'Vendor SMS per client per day', 'Outreach'),
  ('template:vendor_rfp_email', jsonb_build_object(
     'subject', to_jsonb('{{couple_names}} would like to book {{category}}'::text),
     'body', to_jsonb($q$Hello {{vendor_name}},

{{couple_names}} are planning their wedding{{wedding_date}} and have {{budget}} set aside for {{category}}.

Location: {{location}}

Open the official brief and accept the job here:
{{deal_url}}

Accepting claims the job, creates your free vendor profile on 9Ja Wedding Planner and opens a tracked conversation with the couple. If you cannot take it, decline from the same page and we will keep looking.

Sent through 9Ja Wedding Planner - money moves directly between you and the couple; the platform never holds funds.$q$::text)
  ), 'Vendor RFP email template', 'Outreach'),
  ('template:vendor_rfp_sms', to_jsonb($q${{couple_names}} via 9Ja Wedding Planner: {{budget}} {{category}} request{{wedding_date}} in {{location}}. Brief and accept: {{deal_url}}$q$::text), 'Vendor RFP SMS template', 'Outreach')
ON CONFLICT (key) DO NOTHING;
