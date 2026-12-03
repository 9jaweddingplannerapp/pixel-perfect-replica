-- Paid tiers.
--
-- `user_entitlements` is the record of what an account has paid for. It is written by the
-- platform (service role, or an admin through the portal) and read by the owner; a signed-in
-- user can never insert their own entitlement. Every privilege below reads this table through
-- `has_active_entitlement()`, so expiry is enforced in one place.
--
--   couple_wedding_pass  ₦5,000 once     unlimited plan edits + AI questions, exports
--   vendor_pro_monthly   ₦5,000 / month  search boost, Pro badge, 20 images per post
--   vendor_pro_annual    ₦45,000 / year  the same, billed yearly
--
-- The platform records what was paid; it never holds funds or charges a card itself.

CREATE TABLE IF NOT EXISTS public.user_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('couple_wedding_pass', 'vendor_pro_monthly', 'vendor_pro_annual')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  payment_reference text UNIQUE,
  amount_paid numeric NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_entitlements_user_idx ON public.user_entitlements(user_id, status);
CREATE INDEX IF NOT EXISTS user_entitlements_tier_idx ON public.user_entitlements(tier) WHERE status = 'active';

GRANT SELECT ON public.user_entitlements TO authenticated;
GRANT ALL ON public.user_entitlements TO service_role;
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own entitlements" ON public.user_entitlements;
CREATE POLICY "own entitlements" ON public.user_entitlements
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admins read entitlements" ON public.user_entitlements;
CREATE POLICY "admins read entitlements" ON public.user_entitlements
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'system_admin'));

-- One place that decides whether a paid tier is live right now.
CREATE OR REPLACE FUNCTION public.has_active_entitlement(_user uuid, _tier text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_entitlements e
     WHERE e.user_id = _user
       AND e.tier = _tier
       AND e.status = 'active'
       AND (e.expires_at IS NULL OR e.expires_at > now())
  )
$$;
GRANT EXECUTE ON FUNCTION public.has_active_entitlement(uuid, text) TO authenticated;

-- Either Pro cadence counts as Pro.
CREATE OR REPLACE FUNCTION public.has_vendor_pro(_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_active_entitlement(_user, 'vendor_pro_monthly')
      OR public.has_active_entitlement(_user, 'vendor_pro_annual')
$$;
GRANT EXECUTE ON FUNCTION public.has_vendor_pro(uuid) TO authenticated;

-- 1. Couple Wedding Pass: no daily edit cap, and every edit is still logged for the meter.
CREATE OR REPLACE FUNCTION public.plan_edit_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; owner uuid;
BEGIN
  -- status-only changes (mark complete / reopen) don't count
  IF (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at') THEN RETURN NEW; END IF;
  owner := coalesce(auth.uid(), NEW.user_id);
  IF NOT public.has_active_entitlement(owner, 'couple_wedding_pass') THEN
    SELECT count(*) INTO n FROM public.plan_edit_log WHERE plan_id = NEW.id AND created_at >= public.lagos_day_start();
    IF n >= 10 THEN RAISE EXCEPTION 'Daily edit limit reached: you can change this plan''s details 10 times a day. Try again tomorrow.'; END IF;
  END IF;
  INSERT INTO public.plan_edit_log(plan_id, user_id) VALUES (NEW.id, owner);
  RETURN NEW;
END $$;

-- 2. Couple Wedding Pass: no daily AI cap.
CREATE OR REPLACE FUNCTION public.ai_message_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; owner uuid;
BEGIN
  IF NEW.role <> 'user' THEN RETURN NEW; END IF;
  SELECT user_id INTO owner FROM public.wedding_plans WHERE id = NEW.plan_id;
  IF public.has_active_entitlement(owner, 'couple_wedding_pass') THEN RETURN NEW; END IF;
  SELECT count(*) INTO n FROM public.ai_messages m JOIN public.wedding_plans p ON p.id = m.plan_id
    WHERE p.user_id = owner AND m.role = 'user' AND m.created_at >= public.lagos_day_start();
  IF n >= 30 THEN RAISE EXCEPTION 'Daily AI limit reached: you can ask the AI planner 30 questions a day. Try again tomorrow.'; END IF;
  RETURN NEW;
END $$;

-- 3. Vendor Pro: 20 images per portfolio post instead of 10. The table check gives the outer
-- bound; this trigger gives the free tier its smaller one, so the limit cannot be bypassed by
-- writing to the table directly.
ALTER TABLE public.portfolio_posts DROP CONSTRAINT IF EXISTS portfolio_posts_check;
ALTER TABLE public.portfolio_posts
  ADD CONSTRAINT portfolio_posts_check CHECK (cardinality(images) BETWEEN 1 AND 20);

CREATE OR REPLACE FUNCTION public.portfolio_images_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pro boolean;
BEGIN
  IF cardinality(NEW.images) <= 10 THEN RETURN NEW; END IF;
  SELECT public.has_vendor_pro(v.user_id) INTO pro FROM public.vendors v WHERE v.id = NEW.vendor_id;
  IF NOT COALESCE(pro, false) THEN
    RAISE EXCEPTION 'A free portfolio holds up to 10 images per post. Vendor Pro raises it to 20.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS portfolio_images_limit ON public.portfolio_posts;
CREATE TRIGGER portfolio_images_limit
  BEFORE INSERT OR UPDATE ON public.portfolio_posts
  FOR EACH ROW EXECUTE FUNCTION public.portfolio_images_limit();

-- 4. Vendor Pro search placement. Only vendor ids leave this function, so the public search can
-- sort Pro vendors first without exposing anybody's billing.
CREATE OR REPLACE FUNCTION public.pro_vendor_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT v.id
    FROM public.vendors v
   WHERE v.status = 'approved'
     AND public.has_vendor_pro(v.user_id)
$$;
GRANT EXECUTE ON FUNCTION public.pro_vendor_ids() TO anon, authenticated;
