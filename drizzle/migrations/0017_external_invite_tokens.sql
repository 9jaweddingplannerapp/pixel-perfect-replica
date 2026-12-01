-- 0017_external_invite_tokens
-- The "deal-token bridge": every external (off-platform) vendor request gets a public,
-- unguessable RFP link the planner can send over WhatsApp or SMS. The vendor opens the
-- link, sees the money and the brief first, and claims the job in one tap. Claiming
-- provisions a pending vendor profile, so the conversation continues on the platform
-- instead of leaking into a private WhatsApp thread.

-- 1. Columns -----------------------------------------------------------------------

ALTER TABLE public.external_vendor_invites
  ADD COLUMN IF NOT EXISTS invite_token text NOT NULL
    DEFAULT ('rfp_' || replace(gen_random_uuid()::text, '-', '')),
  ADD COLUMN IF NOT EXISTS viewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS claimed_by uuid,
  ADD COLUMN IF NOT EXISTS claimed_vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS notified_channels text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS last_notified_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS external_invites_token_key
  ON public.external_vendor_invites(invite_token);
CREATE INDEX IF NOT EXISTS idx_external_invites_claimed_vendor
  ON public.external_vendor_invites(claimed_vendor_id);

-- 2. Guard -------------------------------------------------------------------------
-- The token and the claim stamps are written only by the definer RPCs below. Plan
-- owners keep their existing rights (send, mark status, record the channels they used)
-- but cannot forge a claim. The RPCs open a transaction-local flag for their writes.

CREATE OR REPLACE FUNCTION public.external_invites_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE claiming boolean := coalesce(current_setting('app.invite_claim', true), '') = 'on';
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.client_id := COALESCE(auth.uid(), NEW.client_id);
    NEW.status := 'sent';
    NEW.created_at := now();
    NEW.invite_token := COALESCE(NULLIF(trim(NEW.invite_token), ''), 'rfp_' || replace(gen_random_uuid()::text, '-', ''));
  ELSE
    NEW.plan_id := OLD.plan_id;
    NEW.client_id := OLD.client_id;
    NEW.created_at := OLD.created_at;
    NEW.invite_token := OLD.invite_token;
    IF NOT claiming AND NOT public.has_role(auth.uid(), 'system_admin') THEN
      NEW.viewed_at := OLD.viewed_at;
      NEW.claimed_at := OLD.claimed_at;
      NEW.claimed_by := OLD.claimed_by;
      NEW.claimed_vendor_id := OLD.claimed_vendor_id;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS external_invites_guard ON public.external_vendor_invites;
CREATE TRIGGER external_invites_guard BEFORE INSERT OR UPDATE ON public.external_vendor_invites
FOR EACH ROW EXECUTE FUNCTION public.external_invites_guard();

-- 3. Public proposal read ----------------------------------------------------------
-- Returns only what the invited vendor needs: the money, the date, the location, the
-- brief and who sent it. Contact details, plan ids and the invite id stay private.

CREATE OR REPLACE FUNCTION public.get_external_invite(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE inv record;
BEGIN
  SELECT i.*,
         wp.couple_names,
         wp.wedding_date AS plan_date,
         wp.venue        AS plan_venue,
         wp.city         AS plan_city,
         wp.state        AS plan_state,
         wp.guest_count,
         wp.currency     AS plan_currency,
         wp.total_budget,
         pv.business_name AS planner_business,
         pr.full_name     AS owner_name
    INTO inv
  FROM public.external_vendor_invites i
  JOIN public.wedding_plans wp ON wp.id = i.plan_id
  LEFT JOIN public.vendors pv ON pv.id = wp.planner_id
  LEFT JOIN public.profiles pr ON pr.id = wp.user_id
  WHERE i.invite_token = _token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 'missing');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'status', inv.status,
    'category', inv.category,
    'vendor_name', inv.vendor_name,
    'budget_allocated', inv.budget_allocated,
    'plan_budget', inv.total_budget,
    'wedding_date', COALESCE(inv.wedding_date, inv.plan_date),
    'couple_names', inv.couple_names,
    'planner_name', COALESCE(inv.planner_business, NULLIF(inv.owner_name, ''), 'A couple'),
    'venue', inv.plan_venue,
    'city', COALESCE(inv.plan_city, inv.city),
    'state', COALESCE(inv.plan_state, inv.state),
    'guest_count', inv.guest_count,
    'currency', COALESCE(inv.plan_currency, 'NGN'),
    'requirements', inv.message,
    'created_at', inv.created_at,
    'claimed', inv.claimed_at IS NOT NULL
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.get_external_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_external_invite(text) TO anon, authenticated;

-- 4. Viewed stamp -------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mark_external_invite_viewed(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE inv record;
BEGIN
  PERFORM set_config('app.invite_claim', 'on', true);
  UPDATE public.external_vendor_invites
     SET status = CASE WHEN status = 'sent' THEN 'viewed' ELSE status END,
         viewed_at = COALESCE(viewed_at, now())
   WHERE invite_token = _token
   RETURNING * INTO inv;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;
  RETURN jsonb_build_object('ok', true, 'status', inv.status, 'viewed_at', inv.viewed_at);
END $$;

REVOKE EXECUTE ON FUNCTION public.mark_external_invite_viewed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_external_invite_viewed(text) TO anon, authenticated;

-- 5. One-tap claim ------------------------------------------------------------------
-- Signed-in vendor claims the job. If they have no vendor profile yet, one is created
-- from the directory data already in the invite (name, category, city, state, phone) and
-- stays 'pending' until an admin approves it. Repeat claims are idempotent.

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
    INSERT INTO public.vendors (user_id, business_name, categories, city, state, phone, service_areas)
    VALUES (uid, inv.vendor_name, ARRAY[inv.category], inv.city, inv.state, inv.vendor_phone, inv.city)
    RETURNING * INTO v;
    created := true;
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

-- 6. Polite decline -----------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.decline_external_invite(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE inv record;
BEGIN
  PERFORM set_config('app.invite_claim', 'on', true);
  UPDATE public.external_vendor_invites
     SET status = 'declined', viewed_at = COALESCE(viewed_at, now())
   WHERE invite_token = _token
     AND status <> 'accepted'
   RETURNING * INTO inv;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;
  RETURN jsonb_build_object('ok', true, 'status', inv.status);
END $$;

REVOKE EXECUTE ON FUNCTION public.decline_external_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.decline_external_invite(text) TO anon, authenticated;
