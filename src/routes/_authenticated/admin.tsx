import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { AdminShell } from "@/components/admin-shell";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Platform admin — 9Ja Wedding Planner" },
      { name: "robots", content: "noindex" },
      { name: "description", content: "Internal platform administration." },
      { property: "og:title", content: "Platform admin" },
      { property: "og:description", content: "Internal platform administration." },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { isAdmin, loading } = useAuth();

  if (loading) return <p className="p-10 text-sm text-muted-foreground">Checking access…</p>;

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Restricted</p>
        <h1 className="mt-1 text-3xl font-semibold">Administrators only</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This portal needs the <code>system_admin</code> role. Ask an existing administrator to grant it, or head back to your
          workspace.
        </p>
        <Link to="/plans" className="mt-6 inline-block text-sm text-primary underline">Back to my workspace</Link>
      </div>
    );
  }

  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  );
}
