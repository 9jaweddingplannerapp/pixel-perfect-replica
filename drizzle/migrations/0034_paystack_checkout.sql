-- Self-serve card checkout through Paystack.
--
-- Until now a paid tier could only be activated by an administrator recording a bank transfer
-- at `/admin/entitlements`. A `payment_intents` row is the missing half: the account starts a
-- checkout for one tier, Paystack returns a hosted authorisation page, and the gateway's
-- signed webhook settles the row and grants the entitlement.
--
-- The table is owner-read only: RLS is on with just a SELECT policy, so a signed-in user can
-- watch their own payment but can never write a status. `settle_payment_intent()` is the only
-- writer and it is granted to `service_role` alone, because the caller must be the gateway
-- webhook (which verifies Paystack's HMAC signature) rather than the browser. A client that
-- could settle its own intent could grant itself a tier for free.
--
-- Prices live in `tier_price_kobo()` so the server never trusts an amount from the request.

CREATE TABLE IF NOT EXISTS public.payment_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text UNIQUE NOT NULL DEFAULT ('9ja_' || replace(gen_random_uuid()::text, '-', '')),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('couple_wedding_pass', 'vendor_pro_monthly', 'vendor_pro_annual')),
  amount_kobo integer NOT NULL CHECK (amount_kobo > 0),
  currency text NOT NULL DEFAULT 'NGN',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'abandoned')),
  gateway text NOT NULL DEFAULT 'paystack',
  authorization_url text,
  access_code text,
  gateway_message text,
  paid_at timestamptz,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_intents_user_idx ON public.payment_intents (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_intents_status_idx ON public.payment_intents (status) WHERE status = 'pending';

GRANT SELECT ON public.payment_intents TO authenticated;
GRANT ALL ON public.payment_intents TO service_role;
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own payment intents" ON public.payment_intents;
CREATE POLICY "own payment intents" ON public.payment_intents
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admins read payment intents" ON public.payment_intents;
CREATE POLICY "admins read payment intents" ON public.payment_intents
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'system_admin'));

-- The price of a tier in kobo (₦1 = 100 kobo). Kept next to `PRICES` in
-- `src/lib/entitlements.ts`; change both together.
CREATE OR REPLACE FUNCTION public.tier_price_kobo(_tier text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE _tier
    WHEN 'couple_wedding_pass' THEN 500000
    WHEN 'vendor_pro_monthly' THEN 500000
    WHEN 'vendor_pro_annual' THEN 4500000
    ELSE NULL
  END
$$;
GRANT EXECUTE ON FUNCTION public.tier_price_kobo(text) TO anon, authenticated, service_role;

-- Start a checkout for the signed-in account. The amount comes from the table above, never
-- from the request, and the caller's own email is returned only for the gateway form.
CREATE OR REPLACE FUNCTION public.create_payment_intent(_tier text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  amount integer;
  row public.payment_intents;
  my_email text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to start a checkout';
  END IF;

  amount := public.tier_price_kobo(_tier);
  IF amount IS NULL THEN
    RAISE EXCEPTION 'Unknown paid tier: %', _tier;
  END IF;

  -- One live checkout per tier per account: starting again abandons the previous attempt.
  UPDATE public.payment_intents
     SET status = 'abandoned', updated_at = now()
   WHERE user_id = uid AND tier = _tier AND status = 'pending';

  INSERT INTO public.payment_intents (user_id, tier, amount_kobo)
  VALUES (uid, _tier, amount)
  RETURNING * INTO row;

  SELECT u.email::text INTO my_email FROM auth.users u WHERE u.id = uid;

  RETURN jsonb_build_object(
    'ok', true,
    'reference', row.reference,
    'tier', row.tier,
    'amount_kobo', row.amount_kobo,
    'currency', row.currency,
    'email', coalesce(my_email, '')
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.create_payment_intent(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_payment_intent(text) TO authenticated, service_role;

-- The hosted-page URL the server got back from Paystack. Only the owner of a pending intent
-- can attach it, and it never changes the amount or status.
CREATE OR REPLACE FUNCTION public.attach_payment_intent_link(_reference text, _url text, _access_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to start a checkout';
  END IF;
  IF _url IS NULL OR _url !~ '^https://' THEN
    RAISE EXCEPTION 'Invalid checkout url';
  END IF;

  UPDATE public.payment_intents
     SET authorization_url = _url, access_code = _access_code, updated_at = now()
   WHERE reference = _reference AND user_id = auth.uid() AND status = 'pending';

  RETURN FOUND;
END $$;

REVOKE EXECUTE ON FUNCTION public.attach_payment_intent_link(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_payment_intent_link(text, text, text) TO authenticated, service_role;

-- What the account (or an admin) may know about one checkout: enough for the "waiting for the
-- gateway" card to resolve, and nothing that could be replayed.
CREATE OR REPLACE FUNCTION public.payment_intent_status(_reference text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row public.payment_intents;
  expires timestamptz;
BEGIN
  SELECT * INTO row FROM public.payment_intents WHERE reference = _reference;
  IF row.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'That payment reference was not found.');
  END IF;
  IF row.user_id <> auth.uid() AND NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'That payment belongs to another account';
  END IF;

  SELECT max(e.expires_at) INTO expires
    FROM public.user_entitlements e
   WHERE e.user_id = row.user_id
     AND e.tier = row.tier
     AND e.payment_reference = row.reference;

  RETURN jsonb_build_object(
    'ok', true,
    'reference', row.reference,
    'tier', row.tier,
    'status', row.status,
    'amount_kobo', row.amount_kobo,
    'paid_at', row.paid_at,
    'entitlement_expires_at', expires,
    'message', coalesce(row.gateway_message, '')
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.payment_intent_status(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.payment_intent_status(text) TO authenticated, service_role;

-- Settle a checkout. Gateway-only: the webhook verifies Paystack's signature before it calls
-- this with the service-role key, so nothing reachable from the browser can mark a payment
-- paid. Idempotent, because Paystack retries webhooks; a short payment is refused rather than
-- granted.
CREATE OR REPLACE FUNCTION public.settle_payment_intent(
  _reference text,
  _paid_amount_kobo integer,
  _gateway_message text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row public.payment_intents;
  term interval;
  start_at timestamptz;
  expires timestamptz;
BEGIN
  SELECT * INTO row FROM public.payment_intents WHERE reference = _reference FOR UPDATE;
  IF row.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Unknown payment reference');
  END IF;
  IF row.status = 'paid' THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'reference', row.reference, 'tier', row.tier);
  END IF;

  IF coalesce(_paid_amount_kobo, 0) < row.amount_kobo THEN
    UPDATE public.payment_intents
       SET status = 'failed', gateway_message = coalesce(_gateway_message, 'Amount paid was less than the tier price'), updated_at = now()
     WHERE id = row.id;
    RETURN jsonb_build_object('ok', false, 'error', 'Amount paid was less than the tier price');
  END IF;

  term := CASE row.tier
    WHEN 'couple_wedding_pass' THEN NULL
    WHEN 'vendor_pro_monthly' THEN interval '1 month'
    WHEN 'vendor_pro_annual' THEN interval '1 year'
  END;

  -- A renewal started while the same tier is still live runs on from its expiry instead of
  -- throwing away the days already paid for.
  SELECT max(e.expires_at) INTO expires
    FROM public.user_entitlements e
   WHERE e.user_id = row.user_id AND e.tier = row.tier AND e.status = 'active';

  IF term IS NULL THEN
    start_at := now();
    expires := NULL;
  ELSE
    start_at := greatest(now(), coalesce(expires, now()));
    expires := start_at + term;
  END IF;

  UPDATE public.payment_intents
     SET status = 'paid', paid_at = now(), settled_at = now(),
         gateway_message = coalesce(_gateway_message, 'Paid'), updated_at = now()
   WHERE id = row.id;

  INSERT INTO public.user_entitlements (
    user_id, tier, status, starts_at, expires_at, payment_reference, amount_paid,
    recorded_by, recorded_by_email
  ) VALUES (
    row.user_id, row.tier, 'active', start_at, expires, row.reference,
    round(row.amount_kobo / 100.0, 2), NULL, 'Paystack (card checkout)'
  )
  ON CONFLICT (payment_reference) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'already', false, 'reference', row.reference, 'tier', row.tier, 'expires_at', expires);
END $$;

REVOKE EXECUTE ON FUNCTION public.settle_payment_intent(text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_payment_intent(text, integer, text) TO service_role;
