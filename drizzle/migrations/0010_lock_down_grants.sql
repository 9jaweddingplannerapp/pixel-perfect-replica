-- 0010_lock_down_grants
-- Supabase gives every new project's API roles blanket DML on public tables through
-- default privileges, which silently widens what the earlier migrations granted.
-- Reset both roles to default-deny and re-grant exactly what each migration asked for.
-- RLS already blocked the extra privileges at the row level; this removes the surface.

-- anon: public catalogue reads only (see 0000 vendors/vendor_categories, 0004
-- portfolio_posts/vendor_services, 0005 vendor_reviews).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON
  public.vendors,
  public.vendor_categories,
  public.portfolio_posts,
  public.vendor_services,
  public.vendor_reviews
TO anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- authenticated: rebuild from the explicit grants in 0000-0008.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Full plan-scoped CRUD (0000 plan tables, 0002 appointments, 0004 portfolio/services,
-- 0005 reviews, 0000 vendor_categories admin management).
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.wedding_plans,
  public.budget_items,
  public.tasks,
  public.guests,
  public.team_members,
  public.saved_vendors,
  public.ai_conversations,
  public.ai_messages,
  public.appointments,
  public.portfolio_posts,
  public.vendor_services,
  public.vendor_reviews,
  public.vendor_categories
TO authenticated;

-- No deletes: bookings (0000), booking_messages (0001), external invites (0007).
GRANT SELECT, INSERT, UPDATE ON
  public.bookings,
  public.booking_messages,
  public.external_vendor_invites
TO authenticated;

-- profiles (0000): no delete.
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
-- user_roles (0000): read only, roles are set by the signup trigger.
GRANT SELECT ON public.user_roles TO authenticated;
-- notifications (0003): clients only mark them read.
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
-- plan_edit_log (0006): written by the trigger, read by the plan members.
GRANT SELECT ON public.plan_edit_log TO authenticated;
-- vendors (0000): the row is created by the signup trigger.
GRANT SELECT, UPDATE ON public.vendors TO authenticated;

GRANT USAGE ON SEQUENCE public.vendor_categories_id_seq TO authenticated;

-- Keep future tables default-deny: new migrations must grant what they need.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

-- booking_plan() is SECURITY DEFINER, so anon could resolve any booking id to its
-- plan id. Only plan members (authenticated) call it, from the review policies.
REVOKE EXECUTE ON FUNCTION public.booking_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_plan(uuid) TO authenticated;
