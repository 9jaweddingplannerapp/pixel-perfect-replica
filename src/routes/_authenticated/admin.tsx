import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — 9Ja Wedding Planner" }, { name: "robots", content: "noindex" }, { name: "description", content: "Internal admin." }, { property: "og:title", content: "Admin" }, { property: "og:description", content: "Internal admin." }] }),
  component: Admin,
});

function Admin() {
  const { isAdmin, loading } = useAuth();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-vendors"],
    enabled: isAdmin,
    queryFn: async () => (await supabase.from("vendors").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  if (loading) return null;
  if (!isAdmin) return <p className="p-8">You don't have access to this page.</p>;

  async function decide(id: string, status: "approved" | "declined") {
    const reason = status === "declined" ? prompt("Reason for declining") : null;
    if (status === "declined" && !reason) return;
    const { error } = await supabase.from("vendors").update({ status, decline_reason: reason }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Vendor ${status}`);
    qc.invalidateQueries({ queryKey: ["admin-vendors"] });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-4xl font-semibold">Vendor applications</h1>
      <div className="mt-6 space-y-3">
        {data?.map((v) => (
          <div key={v.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap justify-between gap-2"><p className="font-display text-xl">{v.business_name}</p><span className="text-sm">{v.status}</span></div>
            <p className="text-sm text-muted-foreground">{v.categories.join(", ")} · {v.city}, {v.state} · {v.phone}</p>
            <p className="mt-1 text-sm">{v.description}</p>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">{v.social_links.map((s) => <a key={s} href={s} target="_blank" rel="noreferrer" className="text-primary underline">{s}</a>)}</div>
            <div className="mt-3 flex gap-2">
              {v.status !== "approved" && <Button size="sm" onClick={() => decide(v.id, "approved")}>Approve</Button>}
              {v.status !== "declined" && <Button size="sm" variant="outline" onClick={() => decide(v.id, "declined")}>Decline</Button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
