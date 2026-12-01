-- 0019_workspace_switching
-- One account, several workspaces. Signup still picks a primary role, but a couple who
-- also runs a business (or a vendor planning their own wedding) should not need a second
-- email address. This migration stores the preferred landing workspace and lets a signed-in
-- account activate a vendor/planner workspace without signing up again.
--
-- The vendor row is created here rather than from the browser because `vendors` has no
-- INSERT policy for clients: onboarding rows are written by the definer signup trigger.

-- 1. Preferred landing workspace ------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS default_workspace text NOT NULL DEFAULT 'couple';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_default_workspace_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_default_workspace_check
  CHECK (default_workspace IN ('couple', 'vendor'));

-- 2. Activate a business workspace in place -------------------------------------
-- Idempotent: an account that already owns a vendor profile just gets the role back, so
-- the dashboard can call this safely. Planner activation is the same vendor row with the
-- `Event Planner` category, matching what /register/planner produces.

CREATE OR REPLACE FUNCTION public.activate_vendor_workspace(
  _business_name text,
  _category text DEFAULT NULL,
  _planner boolean DEFAULT false,
  _city text DEFAULT NULL,
  _state text DEFAULT NULL,
  _phone text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  v record;
  cat text;
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Sign in to activate a business workspace.');
  END IF;

  SELECT * INTO v FROM public.vendors WHERE user_id = uid;
  IF FOUND THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (uid, 'vendor')
    ON CONFLICT DO NOTHING;
    RETURN jsonb_build_object(
      'ok', true,
      'vendor_id', v.id,
      'business_name', v.business_name,
      'created', false,
      'planner', 'Event Planner' = ANY(v.categories),
      'category', v.categories[1]
    );
  END IF;

  IF coalesce(trim(_business_name), '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Enter your business or planner name.');
  END IF;

  cat := CASE WHEN _planner THEN 'Event Planner' ELSE coalesce(nullif(trim(_category), ''), 'Other') END;

  INSERT INTO public.vendors (user_id, business_name, categories, city, state, phone, service_areas)
  VALUES (uid, trim(_business_name), ARRAY[cat], _city, _state, _phone, _city)
  RETURNING * INTO v;

  INSERT INTO public.user_roles (user_id, role) VALUES (uid, 'vendor')
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'vendor_id', v.id,
    'business_name', v.business_name,
    'created', true,
    'planner', _planner,
    'category', cat
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.activate_vendor_workspace(text, text, boolean, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_vendor_workspace(text, text, boolean, text, text, text) TO authenticated;
