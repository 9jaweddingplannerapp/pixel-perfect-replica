-- Admin desk for paid tiers: find the account, record the payment, extend or revoke it.
--
-- `user_entitlements` stays written only by the platform: there is still no client INSERT or
-- UPDATE policy, so an account can never grant itself a tier. These four actions are the
-- authority that records money instead — every one is SECURITY DEFINER and checked against
-- `has_role(auth.uid(), 'system_admin')`, the same rule the admin read policy uses.
--
-- A row is a payment in a ledger, not a mutable subscription: a renewal inserts a new row and
-- every privilege reads `has_active_entitlement()`, which is true while ANY row for that tier
-- is active and unexpired. Extending pushes one row's expiry forward; revoking cancels it.

-- 1. Who is paying? Emails live in auth.users, which the browser cannot read, so the desk
-- searches through one function that returns only what it needs to identify an account.
CREATE OR REPLACE FUNCTION public.admin_find_accounts(_q text)
RETURNS TABLE (user_id uuid, email text, full_name text, active_tiers text[])
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE term text := btrim(coalesce(_q, ''));
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can look up accounts';
  END IF;
  IF length(term) < 3 THEN RETURN; END IF;

  RETURN QUERY
  SELECT u.id,
         coalesce(u.email::text, ''),
         coalesce(p.full_name, ''),
         coalesce(t.tiers, '{}'::text[])
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT e.tier) AS tiers
        FROM public.user_entitlements e
       WHERE e.user_id = u.id
         AND e.status = 'active'
         AND (e.expires_at IS NULL OR e.expires_at > now())
    ) t ON true
   WHERE u.email ILIKE '%' || term || '%'
      OR p.full_name ILIKE '%' || term || '%'
   ORDER BY u.created_at DESC
   LIMIT 20;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_find_accounts(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_find_accounts(text) TO authenticated, service_role;

-- 2. Record a payment. The one-off Couple Pass never expires; the Pro tiers run for the
-- months recorded, and `_months` overrides the cadence when a customer pays for something
-- other than the standard month / year.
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
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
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

  INSERT INTO public.user_entitlements (user_id, tier, status, starts_at, expires_at, amount_paid, payment_reference)
  VALUES (
    _user,
    _tier,
    'active',
    now(),
    CASE WHEN months IS NULL THEN NULL ELSE now() + make_interval(months => months) END,
    coalesce(_amount, 0),
    ref
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_grant_entitlement(uuid, text, numeric, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_grant_entitlement(uuid, text, numeric, text, integer) TO authenticated, service_role;

-- 3. Extend a recorded tier. A live row gains the time on top of what is already paid for; an
-- expired row starts from today, so nobody pays for time they could not use.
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
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can extend a paid tier';
  END IF;

  SELECT * INTO row_e FROM public.user_entitlements WHERE id = _id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No entitlement with that id';
  END IF;
  IF row_e.status = 'cancelled' THEN
    RAISE EXCEPTION 'That tier was revoked — record a new payment instead';
  END IF;

  months := COALESCE(_months, CASE row_e.tier
    WHEN 'vendor_pro_annual' THEN 12
    ELSE 1
  END);
  IF months < 1 OR months > 36 THEN
    RAISE EXCEPTION 'Extend by between 1 and 36 months';
  END IF;

  expiry := GREATEST(coalesce(row_e.expires_at, now()), now()) + make_interval(months => months);
  UPDATE public.user_entitlements
     SET expires_at = expiry, status = 'active'
   WHERE id = _id;

  RETURN expiry;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_extend_entitlement(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_extend_entitlement(uuid, integer) TO authenticated, service_role;

-- 4. Revoke a tier (a refund, a chargeback, a cancellation). The row stays in the ledger; the
-- status change is what removes the privilege, because `has_active_entitlement()` only counts
-- `active` rows.
CREATE OR REPLACE FUNCTION public.admin_revoke_entitlement(_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE changed integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Only system administrators can revoke a paid tier';
  END IF;

  UPDATE public.user_entitlements
     SET status = 'cancelled'
   WHERE id = _id AND status <> 'cancelled';
  GET DIAGNOSTICS changed = ROW_COUNT;

  IF changed = 0 THEN
    RAISE EXCEPTION 'That tier is missing or already revoked';
  END IF;
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_revoke_entitlement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_entitlement(uuid) TO authenticated, service_role;
