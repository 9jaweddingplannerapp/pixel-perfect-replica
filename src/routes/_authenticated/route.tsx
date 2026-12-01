import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { DashboardShell } from "@/components/dashboard-shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/login" });
  },
  component: SignedInShell,
});

// The admin portal brings its own chrome; everything else uses the planning workspace.
function SignedInShell() {
  const pathname = useLocation({ select: (l) => l.pathname });
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return <Outlet />;
  return <DashboardShell />;
}
