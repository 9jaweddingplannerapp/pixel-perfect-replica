-- 0011_restrict_definer_rpcs
-- 0010 closed anon execute on booking_plan(); the other SECURITY DEFINER helpers were
-- still callable with the publishable key alone. None of them are reached by an anon
-- session: every policy that calls owns_plan() or is_booking_participant() is granted
-- TO authenticated only, and the public anon policies (approved vendors, active
-- categories, approved portfolio/services, reviews) use plain column checks or an
-- EXISTS subquery on vendors. my_usage_today() and approve_verified_vendor() are
-- app RPCs called after sign-in.
--
-- Revoke from PUBLIC as well as anon: functions are granted to PUBLIC by default, so
-- revoking the role alone would leave anon inheriting execute.

REVOKE EXECUTE ON FUNCTION public.owns_plan(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_booking_participant(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_usage_today(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.approve_verified_vendor(uuid) FROM PUBLIC, anon;

-- Signed-in users keep them: owns_plan() and is_booking_participant() run inside the
-- RLS policies they read and write through, my_usage_today() powers the daily-limit
-- badge, approve_verified_vendor() completes the 40-second vendor verification.
-- service_role is granted explicitly because it no longer inherits via PUBLIC.
GRANT EXECUTE ON FUNCTION public.owns_plan(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_booking_participant(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_usage_today(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_verified_vendor(uuid) TO authenticated, service_role;
