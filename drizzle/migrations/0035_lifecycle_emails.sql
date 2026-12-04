-- Transactional lifecycle email.
--
-- Booking requests, accepts and declines, appointment changes and new chat messages already
-- become `notifications` rows, but those are only visible while the other side is in the app.
-- A vendor who checks their dashboard twice a day misses a request until it is stale.
--
-- `email_outbox` is the audit trail of what the platform actually emailed, to whom, and why.
-- One row per (event, recipient): `dedupe_key` is unique, so a retried send cannot deliver the
-- same event twice and a client cannot use the sender to mail someone over and over.
--
-- The browser never writes this table directly — `log_lifecycle_email()` and
-- `finish_lifecycle_email()` are definer functions that require the caller to be a participant
-- in the booking. `booking_participant_contacts()` is the only way to learn a participant's
-- address, because `auth.users` is not readable from the client.

CREATE TABLE IF NOT EXISTS public.email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sent_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('booking', 'cancellation', 'appointment', 'message', 'vendor', 'plan')),
  dedupe_key text NOT NULL,
  to_email text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  link text,
  provider text NOT NULL DEFAULT 'resend',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  CONSTRAINT email_outbox_dedupe_key_key UNIQUE (dedupe_key)
);

CREATE INDEX IF NOT EXISTS email_outbox_recipient_idx ON public.email_outbox (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS email_outbox_booking_idx ON public.email_outbox (booking_id, created_at DESC);

GRANT SELECT ON public.email_outbox TO authenticated;
GRANT ALL ON public.email_outbox TO service_role;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recipient reads own emails" ON public.email_outbox;
CREATE POLICY "recipient reads own emails" ON public.email_outbox
  FOR SELECT TO authenticated USING (recipient_id = auth.uid() OR sent_by = auth.uid());

DROP POLICY IF EXISTS "admins read the outbox" ON public.email_outbox;
CREATE POLICY "admins read the outbox" ON public.email_outbox
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'system_admin'));

-- Who is on this booking, with the address to reach them. Same three sides as
-- `notify_booking_party()`: the hired vendor, the couple (requester, plan owner and linked
-- couple account) and the lead planner.
CREATE OR REPLACE FUNCTION public.booking_participant_contacts(_booking uuid)
RETURNS TABLE (user_id uuid, email text, full_name text, side text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_booking_participant(_booking) AND NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'You are not part of this booking';
  END IF;

  RETURN QUERY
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
END $$;

REVOKE EXECUTE ON FUNCTION public.booking_participant_contacts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_participant_contacts(uuid) TO authenticated, service_role;

-- Claim one send. Returns false when this exact event has already been logged for this
-- recipient, so the caller skips the delivery instead of mailing the same alert twice.
CREATE OR REPLACE FUNCTION public.log_lifecycle_email(
  _recipient uuid,
  _booking uuid,
  _kind text,
  _dedupe text,
  _to text,
  _subject text,
  _body text,
  _link text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to send an alert';
  END IF;
  IF _booking IS NULL OR NOT public.is_booking_participant(_booking) THEN
    RAISE EXCEPTION 'You are not part of this booking';
  END IF;
  IF _recipient = auth.uid() THEN
    RAISE EXCEPTION 'You cannot email yourself an alert';
  END IF;

  INSERT INTO public.email_outbox (recipient_id, sent_by, booking_id, kind, dedupe_key, to_email, subject, body, link, status)
  VALUES (_recipient, auth.uid(), _booking, _kind, _dedupe, _to, left(_subject, 200), _body, _link, 'queued')
  ON CONFLICT (dedupe_key) DO NOTHING;

  inserted := FOUND;
  RETURN inserted;
END $$;

REVOKE EXECUTE ON FUNCTION public.log_lifecycle_email(uuid, uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_lifecycle_email(uuid, uuid, text, text, text, text, text, text) TO authenticated, service_role;

-- Close the ledger row after the gateway answered. Only the account that logged it (or an
-- admin) may finish it, and only a queued row changes.
CREATE OR REPLACE FUNCTION public.finish_lifecycle_email(_dedupe text, _status text, _error text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _status NOT IN ('sent', 'failed', 'skipped') THEN
    RAISE EXCEPTION 'Unknown email status: %', _status;
  END IF;

  UPDATE public.email_outbox
     SET status = _status,
         error = _error,
         sent_at = CASE WHEN _status = 'sent' THEN now() ELSE sent_at END
   WHERE dedupe_key = _dedupe
     AND status = 'queued'
     AND (sent_by = auth.uid() OR public.has_role(auth.uid(), 'system_admin'));

  RETURN FOUND;
END $$;

REVOKE EXECUTE ON FUNCTION public.finish_lifecycle_email(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finish_lifecycle_email(text, text, text) TO authenticated, service_role;
