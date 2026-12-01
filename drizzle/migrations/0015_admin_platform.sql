-- 0015_admin_platform
-- Read access and server-side aggregation for the platform admin portal.
--
-- Admin pages previously returned nothing because every plan-scoped table only had
-- `owns_plan()` policies. `system_admin` gets SELECT policies here; writes stay where
-- they already were (vendor approval via vendors_guard, categories via
-- "admin manage categories"). Cross-table metrics come from one SECURITY DEFINER RPC
-- so the browser never has to scan whole tables.

-- 1. Admin read policies -----------------------------------------------------------

DROP POLICY IF EXISTS "admin reads profiles" ON public.profiles;
CREATE POLICY "admin reads profiles" ON public.profiles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads roles" ON public.user_roles;
CREATE POLICY "admin reads roles" ON public.user_roles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads plans" ON public.wedding_plans;
CREATE POLICY "admin reads plans" ON public.wedding_plans FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads bookings" ON public.bookings;
CREATE POLICY "admin reads bookings" ON public.bookings FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads budget items" ON public.budget_items;
CREATE POLICY "admin reads budget items" ON public.budget_items FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads ai messages" ON public.ai_messages;
CREATE POLICY "admin reads ai messages" ON public.ai_messages FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads ai conversations" ON public.ai_conversations;
CREATE POLICY "admin reads ai conversations" ON public.ai_conversations FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads external invites" ON public.external_vendor_invites;
CREATE POLICY "admin reads external invites" ON public.external_vendor_invites FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admin reads edit log" ON public.plan_edit_log;
CREATE POLICY "admin reads edit log" ON public.plan_edit_log FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

-- 2. Platform analytics -------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_platform_analytics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Administrators only';
  END IF;

  SELECT jsonb_build_object(
    'generated_at', now(),
    'north_star_target', 25,
    'totals', jsonb_build_object(
      'couples', (SELECT count(*) FROM public.user_roles WHERE role = 'client'),
      'vendors', (SELECT count(*) FROM public.vendors),
      'approved_vendors', (SELECT count(*) FROM public.vendors WHERE status = 'approved'),
      'pending_vendors', (SELECT count(*) FROM public.vendors WHERE status = 'pending'),
      'declined_vendors', (SELECT count(*) FROM public.vendors WHERE status = 'declined'),
      'planners', (SELECT count(*) FROM public.vendors WHERE 'Event Planner' = ANY(categories)),
      'plans', (SELECT count(*) FROM public.wedding_plans),
      'active_plans', (SELECT count(*) FROM public.wedding_plans WHERE status <> 'Completed'),
      'linked_couples', (SELECT count(*) FROM public.wedding_plans WHERE couple_user_id IS NOT NULL),
      'bookings', (SELECT count(*) FROM public.bookings),
      'confirmed_bookings', (SELECT count(*) FROM public.bookings WHERE status IN ('CONFIRMED','IN_PROGRESS','COMPLETED')),
      'completed_bookings', (SELECT count(*) FROM public.bookings WHERE status = 'COMPLETED'),
      'gmv', (SELECT COALESCE(sum(agreed_fee), 0) FROM public.bookings),
      'received', (SELECT COALESCE(sum(amount_received), 0) FROM public.bookings),
      'confirmed_this_week', (SELECT count(*) FROM public.bookings
        WHERE status IN ('CONFIRMED','IN_PROGRESS','COMPLETED')
          AND updated_at >= now() - interval '7 days'),
      'ai_messages_today', (SELECT count(*) FROM public.ai_messages WHERE created_at >= public.lagos_day_start()),
      'plan_edits_today', (SELECT count(*) FROM public.plan_edit_log WHERE created_at >= public.lagos_day_start())
    ),
    'monthly', (
      SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.month), '[]'::jsonb)
      FROM (
        SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
               count(*) AS bookings,
               count(*) FILTER (WHERE status IN ('CONFIRMED','IN_PROGRESS','COMPLETED')) AS confirmed,
               COALESCE(sum(agreed_fee), 0) AS gmv,
               COALESCE(sum(amount_received), 0) AS received
        FROM public.bookings
        WHERE created_at >= date_trunc('month', now()) - interval '5 months'
        GROUP BY 1
      ) m
    ),
    'wedding_types', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('label', t.wedding_type, 'count', t.n) ORDER BY t.n DESC), '[]'::jsonb)
      FROM (SELECT wedding_type, count(*) AS n FROM public.wedding_plans GROUP BY 1) t
    ),
    'statuses', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('label', t.status, 'count', t.n) ORDER BY t.n DESC), '[]'::jsonb)
      FROM (SELECT status, count(*) AS n FROM public.wedding_plans GROUP BY 1) t
    ),
    'states', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('label', t.state, 'count', t.n) ORDER BY t.n DESC), '[]'::jsonb)
      FROM (
        SELECT COALESCE(NULLIF(trim(state), ''), 'Not set') AS state, count(*) AS n
        FROM public.wedding_plans GROUP BY 1 ORDER BY n DESC LIMIT 8
      ) t
    ),
    'categories', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('label', t.category, 'count', t.n) ORDER BY t.n DESC), '[]'::jsonb)
      FROM (
        SELECT category, count(*) AS n
        FROM public.vendors, unnest(categories) AS category
        GROUP BY 1 ORDER BY n DESC LIMIT 10
      ) t
    ),
    'booking_services', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('label', t.service, 'count', t.n) ORDER BY t.n DESC), '[]'::jsonb)
      FROM (SELECT service, count(*) AS n FROM public.bookings GROUP BY 1 ORDER BY n DESC LIMIT 8) t
    )
  ) INTO result;

  RETURN result;
END $$;

REVOKE EXECUTE ON FUNCTION public.get_platform_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_platform_analytics() TO authenticated;

-- 3. Admin actions ------------------------------------------------------------------

-- Emergency broadcast: writes one notification per account. Notification inserts are
-- otherwise trigger-only, so this stays a definer function gated on system_admin.
CREATE OR REPLACE FUNCTION public.admin_broadcast(_title text, _body text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE sent integer := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Administrators only';
  END IF;
  IF length(trim(coalesce(_title, ''))) < 3 THEN
    RAISE EXCEPTION 'Give the broadcast a title';
  END IF;

  INSERT INTO public.notifications (user_id, kind, title, body, link, dedupe_key)
  SELECT u.id, 'system', left(trim(_title), 120), nullif(trim(_body), ''), '/plans',
         'broadcast-' || gen_random_uuid()
  FROM auth.users u;

  GET DIAGNOSTICS sent = ROW_COUNT;
  RETURN sent;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_broadcast(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_broadcast(text, text) TO authenticated;

-- Reset today's 10-edit allowance for one plan (VIP couples, high-volume planners).
CREATE OR REPLACE FUNCTION public.admin_reset_plan_edits(_plan uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE cleared integer := 0;
BEGIN
  IF NOT public.has_role(auth.uid(), 'system_admin') THEN
    RAISE EXCEPTION 'Administrators only';
  END IF;
  DELETE FROM public.plan_edit_log
   WHERE plan_id = _plan AND created_at >= public.lagos_day_start();
  GET DIAGNOSTICS cleared = ROW_COUNT;
  RETURN cleared;
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_reset_plan_edits(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_plan_edits(uuid) TO authenticated;
