-- Invite a platform administrator by email, with a one-time setup link.
--
-- Before this, `admin_grant_admin_role` could only promote an account that already existed, so
-- a new moderator had to sign up as a couple or vendor first. An invitation is the missing
-- half: the desk creates a pending row with a 32-character token (`adm_…`), emails a link,
-- and the recipient creates their own password at `/admin-invite/<token>`. Acceptance is
-- email-pinned, single-use and expires after 7 days.
--
-- The table is sealed: RLS is on with no policies, so nobody — not even an administrator —
-- reads it directly from the browser. Every path is a definer function gated on
-- `has_role(auth.uid(), 'system_admin')`.

CREATE TABLE IF NOT EXISTS public.admin_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_token text UNIQUE NOT NULL DEFAULT ('adm_' || replace(gen_random_uuid()::text, '-', '')),
  email text NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_invitations_email_idx
  ON public.admin_invitations (lower(email));
CREATE INDEX IF NOT EXISTS admin_invitations_status_idx
  ON public.admin_invitations (status, expires_at);

ALTER TABLE public.admin_invitations ENABLE ROW LEVEL SECURITY;

-- An invited administrator should land on the desk after signing in. `admin` joins the two
-- personal workspaces as a stored preference; `landingPath()` still refuses it unless the
-- account actually holds `system_admin`, so a stale value cannot dead-end.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_default_workspace_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_default_workspace_check
  CHECK (default_workspace IN ('couple', 'vendor', 'admin'));

-- Create (or re-issue) an invitation. Cancelling the previous pending row keeps exactly one
-- live link per address, so "resend" cannot leave two working tokens behind.
CREATE OR REPLACE FUNCTION public.admin_create_invitation(_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  address text := lower(btrim(coalesce(_email, '')));
  existing uuid;
  row_id uuid;
  token text;
  expiry timestamptz := now() + interval '7 days';
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can invite an administrator';
  END IF;
  IF address !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address';
  END IF;

  SELECT u.id INTO existing FROM auth.users u WHERE lower(u.email) = address;
  IF existing IS NOT NULL THEN
    IF public.has_role(existing, 'system_admin') THEN
      RAISE EXCEPTION 'That account is already an administrator';
    END IF;
    RAISE EXCEPTION 'An account already uses the email % — promote it instead of inviting', address;
  END IF;

  UPDATE public.admin_invitations
     SET status = 'revoked', updated_at = now()
   WHERE lower(email) = address AND status = 'pending';

  INSERT INTO public.admin_invitations (email, invited_by, expires_at)
  VALUES (address, auth.uid(), expiry)
  RETURNING id, invite_token INTO row_id, token;

  RETURN jsonb_build_object('ok', true, 'id', row_id, 'email', address, 'token', token, 'expires_at', expiry);
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_create_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_invitation(text) TO authenticated, service_role;

-- The desk's list. The token is returned only so an administrator can copy the link; accepted
-- and revoked rows stay visible as the audit trail.
CREATE OR REPLACE FUNCTION public.admin_list_invitations()
RETURNS TABLE (
  id uuid,
  email text,
  status text,
  invite_token text,
  invited_by uuid,
  inviter_name text,
  invited_at timestamptz,
  expires_at timestamptz,
  accepted_at timestamptz,
  accepted_by uuid,
  accepted_email text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can view invitations';
  END IF;

  RETURN QUERY
  SELECT i.id,
         i.email,
         i.status,
         i.invite_token,
         i.invited_by,
         coalesce(p.full_name, ''),
         i.created_at,
         i.expires_at,
         i.accepted_at,
         i.accepted_by,
         coalesce(u.email::text, '')
    FROM public.admin_invitations i
    LEFT JOIN public.profiles p ON p.id = i.invited_by
    LEFT JOIN auth.users u ON u.id = i.accepted_by
   ORDER BY (i.status = 'pending') DESC, i.created_at DESC;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_list_invitations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_invitations() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_revoke_invitation(_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can revoke an invitation';
  END IF;

  UPDATE public.admin_invitations
     SET status = 'revoked', updated_at = now()
   WHERE id = _id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'That invitation is no longer pending';
  END IF;
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_revoke_invitation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_invitation(uuid) TO authenticated, service_role;

-- What the email sender needs, read from the row rather than the request body, so a signed-in
-- account cannot use the platform's Resend key to mail an arbitrary address.
CREATE OR REPLACE FUNCTION public.admin_invitation_email(_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row public.admin_invitations;
  inviter text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can send an invitation';
  END IF;

  SELECT * INTO row FROM public.admin_invitations WHERE id = _id;
  IF row.id IS NULL THEN
    RAISE EXCEPTION 'That invitation no longer exists';
  END IF;
  IF row.status <> 'pending' THEN
    RAISE EXCEPTION 'That invitation is % and cannot be sent again', row.status;
  END IF;
  IF row.expires_at <= now() THEN
    RAISE EXCEPTION 'That invitation has expired — create a fresh one';
  END IF;

  SELECT coalesce(full_name, '') INTO inviter FROM public.profiles WHERE id = row.invited_by;

  RETURN jsonb_build_object(
    'ok', true,
    'id', row.id,
    'email', row.email,
    'token', row.invite_token,
    'expires_at', row.expires_at,
    'inviter_name', coalesce(inviter, 'The platform team')
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_invitation_email(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_invitation_email(uuid) TO authenticated, service_role;

-- Public preview for the setup page. It never returns ids, and it reports a closed invitation
-- as a plain error instead of raising, so a stranger with a dead link sees a card, not a 500.
CREATE OR REPLACE FUNCTION public.get_admin_invitation_preview(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row public.admin_invitations;
  inviter text;
BEGIN
  IF _token IS NULL OR _token !~ '^adm_[A-Za-z0-9]{16,64}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation link is not valid.');
  END IF;

  SELECT * INTO row FROM public.admin_invitations WHERE invite_token = _token;
  IF row.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation link is not valid.');
  END IF;
  IF row.status = 'accepted' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation has already been used. Sign in to reach the admin desk.');
  END IF;
  IF row.status = 'revoked' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation was revoked by the platform team.');
  END IF;
  IF row.status = 'expired' OR row.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This invitation has expired. Ask the platform team for a fresh link.');
  END IF;

  SELECT coalesce(full_name, '') INTO inviter FROM public.profiles WHERE id = row.invited_by;

  RETURN jsonb_build_object(
    'ok', true,
    'email', row.email,
    'inviter_name', coalesce(inviter, 'The platform team'),
    'expires_at', row.expires_at
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.get_admin_invitation_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_invitation_preview(text) TO anon, authenticated, service_role;

-- Claiming the invitation. The account comes from `auth.uid()`, never from the caller, and its
-- address must equal the invited address, so a leaked link is useless without the inbox.
CREATE OR REPLACE FUNCTION public.accept_admin_invitation(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row public.admin_invitations;
  uid uuid := auth.uid();
  my_email text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to accept this invitation';
  END IF;

  SELECT * INTO row FROM public.admin_invitations WHERE invite_token = _token FOR UPDATE;
  IF row.id IS NULL THEN
    RAISE EXCEPTION 'This invitation link is not valid';
  END IF;
  IF row.status = 'accepted' THEN
    RAISE EXCEPTION 'This invitation has already been used';
  END IF;
  IF row.status = 'revoked' THEN
    RAISE EXCEPTION 'This invitation was revoked by the platform team';
  END IF;
  IF row.status = 'expired' OR row.expires_at <= now() THEN
    UPDATE public.admin_invitations SET status = 'expired', updated_at = now() WHERE id = row.id;
    RAISE EXCEPTION 'This invitation has expired — ask the platform team for a fresh link';
  END IF;

  SELECT lower(u.email) INTO my_email FROM auth.users u WHERE u.id = uid;
  IF my_email IS DISTINCT FROM lower(row.email) THEN
    RAISE EXCEPTION 'This invitation is for %, not the account you are signed in as', row.email;
  END IF;

  UPDATE public.admin_invitations
     SET status = 'accepted', accepted_at = now(), accepted_by = uid, updated_at = now()
   WHERE id = row.id;

  INSERT INTO public.user_roles (user_id, role, granted_at, granted_before_tracking)
  VALUES (uid, 'system_admin', now(), false)
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE public.profiles SET default_workspace = 'admin' WHERE id = uid;

  RETURN jsonb_build_object('ok', true, 'email', row.email);
END $$;

REVOKE EXECUTE ON FUNCTION public.accept_admin_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_admin_invitation(text) TO authenticated, service_role;
