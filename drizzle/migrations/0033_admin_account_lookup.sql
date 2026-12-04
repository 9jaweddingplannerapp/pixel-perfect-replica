-- An explicit account lookup for the admin desk.
--
-- `admin_grant_admin_role` refuses an email with no account, and the desk used to detect that
-- by matching the English text of the exception ("No account uses the email"). That is a
-- translation and a refactor away from silently breaking the invitation offer, and it never
-- told the desk whether the address already *is* an administrator.
--
-- This function answers both questions before anything is written, and is the only path the
-- desk needs: `exists = false` → offer an invitation, `is_admin = true` → nothing to do,
-- otherwise grant. It reads `auth.users` inside a `system_admin`-gated definer function, so
-- the browser still never touches the auth schema.

CREATE OR REPLACE FUNCTION public.admin_account_lookup(_email text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  address text := lower(btrim(coalesce(_email, '')));
  account uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can look up an account';
  END IF;

  IF address = '' THEN
    RETURN jsonb_build_object('ok', false, 'exists', false, 'is_admin', false, 'error', 'Enter an email address.');
  END IF;
  IF address !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RETURN jsonb_build_object('ok', false, 'exists', false, 'is_admin', false, 'error', 'Enter a valid email address.');
  END IF;

  SELECT u.id INTO account
    FROM auth.users u
   WHERE lower(u.email) = address
   LIMIT 1;

  RETURN jsonb_build_object(
    'ok', true,
    'email', address,
    'exists', account IS NOT NULL,
    'is_admin', account IS NOT NULL AND public.has_role(account, 'system_admin')
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_account_lookup(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_account_lookup(text) TO authenticated, service_role;
