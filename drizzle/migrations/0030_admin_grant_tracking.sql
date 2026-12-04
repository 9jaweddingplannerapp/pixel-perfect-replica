-- A real marker for admin grants that predate role tracking.
--
-- `0029` added `user_roles.granted_at` with a default of `now()`, so every administrator who
-- already held the role when that migration ran ended up with the migration timestamp. The
-- desk showed it as a grant date, which is wrong: the grant happened at some unknown earlier
-- point. This migration adds `granted_before_tracking`, backfills it for every admin row that
-- exists now (all of them predate the column), and returns it from `admin_list_admins`, so the
-- desk can say "exact date not recorded" instead of pretending.

ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS granted_before_tracking boolean NOT NULL DEFAULT false;

-- At this moment every existing `system_admin` row was granted before tracking existed. New
-- grants through `admin_grant_admin_role` set the flag to false explicitly.
UPDATE public.user_roles
   SET granted_before_tracking = true
 WHERE role = 'system_admin';

-- The return type changes, so the function has to be recreated rather than replaced.
DROP FUNCTION IF EXISTS public.admin_list_admins();

CREATE FUNCTION public.admin_list_admins()
RETURNS TABLE (user_id uuid, email text, full_name text, granted_at timestamptz, granted_before_tracking boolean)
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
         r.granted_at,
         r.granted_before_tracking
    FROM public.user_roles r
    JOIN auth.users u ON u.id = r.user_id
    LEFT JOIN public.profiles p ON p.id = r.user_id
   WHERE r.role = 'system_admin'
   ORDER BY r.granted_before_tracking, r.granted_at, u.email;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_list_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated, service_role;

-- A grant recorded now is tracked, and re-granting an older admin keeps their pre-tracking
-- flag because the original date is still unknown.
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

  INSERT INTO public.user_roles (user_id, role, granted_at, granted_before_tracking)
  VALUES (target, 'system_admin', now(), false)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN target;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_grant_admin_role(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_admin_role(text) TO authenticated, service_role;
