-- Who moved the money.
--
-- `user_entitlements` recorded the amount, reference and dates but not the administrator who
-- recorded, extended or revoked a payment. For money that is the missing half of the record:
-- a refund or a chargeback needs a name against it. The 0027 functions now stamp the acting
-- admin's id and email snapshot on the row, one pair per action, so a row shows who recorded
-- it, who last extended it and who revoked it — none of them overwritten by a later action.
--
-- The email is a snapshot from `auth.users` at the moment of the write, not a join: an admin
-- who later changes their address must not rewrite the history of a payment they recorded.
-- `authenticated` still holds SELECT only on this table, and writes still go through the
-- `system_admin`-gated definer functions, so these columns cannot be set by a client.
--
-- Rows recorded before this migration keep NULL actors and read as "not recorded" in the desk;
-- there is no honest way to recover who took those payments.

ALTER TABLE public.user_entitlements
  ADD COLUMN IF NOT EXISTS recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recorded_by_email text,
  ADD COLUMN IF NOT EXISTS extended_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS extended_by_email text,
  ADD COLUMN IF NOT EXISTS extended_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revoked_by_email text,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

-- 1. Grant: stamp the recorder at insert time.
CREATE OR REPLACE FUNCTION public.admin_grant_entitlement(
  _user uuid,
  _tier text,
  _amount numeric DEFAULT 0,
  _reference text DEFAULT NULL,
  _months integer DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ref text := NULLIF(btrim(coalesce(_reference, '')), '');
  months integer;
  new_id uuid;
  actor uuid := auth.uid();
  actor_email text;
BEGIN
  IF NOT public.has_role(actor, 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can record a paid tier';
  END IF;
  IF _tier NOT IN ('couple_wedding_pass', 'vendor_pro_monthly', 'vendor_pro_annual') THEN
    RAISE EXCEPTION 'Unknown tier: %', _tier;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _user) THEN
    RAISE EXCEPTION 'No account with that id';
  END IF;
  IF coalesce(_amount, 0) < 0 THEN
    RAISE EXCEPTION 'The amount paid cannot be negative';
  END IF;
  IF ref IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_entitlements WHERE payment_reference = ref) THEN
    RAISE EXCEPTION 'Payment reference % is already recorded', ref;
  END IF;

  months := COALESCE(_months, CASE _tier
    WHEN 'vendor_pro_monthly' THEN 1
    WHEN 'vendor_pro_annual' THEN 12
  END);
  IF months IS NOT NULL AND (months < 1 OR months > 36) THEN
    RAISE EXCEPTION 'A tier runs for between 1 and 36 months';
  END IF;

  SELECT u.email::text INTO actor_email FROM auth.users u WHERE u.id = actor;

  INSERT INTO public.user_entitlements (
    user_id, tier, status, starts_at, expires_at, amount_paid, payment_reference,
    recorded_by, recorded_by_email
  )
  VALUES (
    _user,
    _tier,
    'active',
    now(),
    CASE WHEN months IS NULL THEN NULL ELSE now() + make_interval(months => months) END,
    coalesce(_amount, 0),
    ref,
    actor,
    actor_email
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_grant_entitlement(uuid, text, numeric, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_entitlement(uuid, text, numeric, text, integer) TO authenticated, service_role;

-- 2. Extend: stamp who extended and when, without touching the recorder.
CREATE OR REPLACE FUNCTION public.admin_extend_entitlement(_id uuid, _months integer DEFAULT NULL)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row_e public.user_entitlements;
  months integer;
  expiry timestamptz;
  actor uuid := auth.uid();
  actor_email text;
BEGIN
  IF NOT public.has_role(actor, 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can extend a paid tier';
  END IF;

  SELECT * INTO row_e FROM public.user_entitlements WHERE id = _id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No entitlement with that id';
  END IF;
  IF row_e.status = 'cancelled' THEN
    RAISE EXCEPTION 'That tier was revoked - record a new payment instead';
  END IF;

  months := COALESCE(_months, CASE row_e.tier
    WHEN 'vendor_pro_annual' THEN 12
    ELSE 1
  END);
  IF months < 1 OR months > 36 THEN
    RAISE EXCEPTION 'Extend by between 1 and 36 months';
  END IF;

  SELECT u.email::text INTO actor_email FROM auth.users u WHERE u.id = actor;

  expiry := GREATEST(coalesce(row_e.expires_at, now()), now()) + make_interval(months => months);
  UPDATE public.user_entitlements
     SET expires_at = expiry,
         status = 'active',
         extended_by = actor,
         extended_by_email = actor_email,
         extended_at = now()
   WHERE id = _id;

  RETURN expiry;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_extend_entitlement(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_extend_entitlement(uuid, integer) TO authenticated, service_role;

-- 3. Revoke: stamp the revocation; the earlier recorder and extender stay on the row.
CREATE OR REPLACE FUNCTION public.admin_revoke_entitlement(_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changed integer;
  actor uuid := auth.uid();
  actor_email text;
BEGIN
  IF NOT public.has_role(actor, 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can revoke a paid tier';
  END IF;

  SELECT u.email::text INTO actor_email FROM auth.users u WHERE u.id = actor;

  UPDATE public.user_entitlements
     SET status = 'cancelled',
         revoked_by = actor,
         revoked_by_email = actor_email,
         revoked_at = now()
   WHERE id = _id AND status <> 'cancelled';
  GET DIAGNOSTICS changed = ROW_COUNT;

  IF changed = 0 THEN
    RAISE EXCEPTION 'That tier is missing or already revoked';
  END IF;
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_revoke_entitlement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_entitlement(uuid) TO authenticated, service_role;
