import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePlatformAnalytics } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated/admin/system")({
  component: SystemHealth,
});

function SystemHealth() {
  const qc = useQueryClient();
  const { data: a } = usePlatformAnalytics();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [planId, setPlanId] = useState("");
  const [busy, setBusy] = useState(false);

  const edits = useQuery({
    queryKey: ["admin-edit-log"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plan_edit_log")
        .select("id, created_at, user_id, plan_id, wedding_plans(couple_names)")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

  async function broadcast(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) return toast.error("Give the broadcast a title.");
    setBusy(true);
    const { data, error } = await supabase.rpc("admin_broadcast", { _title: title.trim(), _body: body.trim() });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Broadcast sent to ${data ?? 0} accounts`);
    setTitle("");
    setBody("");
  }

  async function resetEdits(e: React.FormEvent) {
    e.preventDefault();
    if (!planId.trim()) return toast.error("Paste the wedding plan id.");
    setBusy(true);
    const { data, error } = await supabase.rpc("admin_reset_plan_edits", { _plan: planId.trim() });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${data ?? 0} edit${data === 1 ? "" : "s"} cleared for today`);
    setPlanId("");
    qc.invalidateQueries({ queryKey: ["admin-edit-log"] });
    qc.invalidateQueries({ queryKey: ["platform-analytics"] });
  }

  return (
    <AdminPage title="System health & quotas" subtitle="Daily Lagos limits, AI volume, the edit log, and platform-wide actions.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Plan edits today</p><p className="font-display text-3xl font-semibold">{a?.totals.plan_edits_today ?? "—"}</p><p className="text-xs text-muted-foreground">Limit: 10 per plan per day</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">AI questions today</p><p className="font-display text-3xl font-semibold">{a?.totals.ai_messages_today ?? "—"}</p><p className="text-xs text-muted-foreground">Limit: 30 per couple per day</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Pending vendors</p><p className="font-display text-3xl font-semibold">{a?.totals.pending_vendors ?? "—"}</p><p className="text-xs text-muted-foreground">40-second auto-approval queue</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Bookings all-time</p><p className="font-display text-3xl font-semibold">{a?.totals.bookings ?? "—"}</p><p className="text-xs text-muted-foreground">{a?.totals.confirmed_this_week ?? 0} confirmed this week</p></div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <form onSubmit={broadcast} className="rounded-2xl border border-border bg-card p-4">
          <p className="flex items-center gap-2 font-semibold"><Megaphone className="h-4 w-4 text-gold" /> Emergency notification broadcast</p>
          <p className="text-xs text-muted-foreground">Sends one in-app notification to every registered account. Use sparingly.</p>
          <div className="mt-3 space-y-3">
            <div><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Scheduled maintenance tonight" /></div>
            <div><Label>Message</Label><Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What should everyone know?" /></div>
            <Button type="submit" disabled={busy}>{busy ? "Working…" : "Send broadcast"}</Button>
          </div>
        </form>

        <form onSubmit={resetEdits} className="rounded-2xl border border-border bg-card p-4">
          <p className="flex items-center gap-2 font-semibold"><RotateCcw className="h-4 w-4 text-gold" /> Reset a plan's daily edit allowance</p>
          <p className="text-xs text-muted-foreground">
            Clears today's <code>plan_edit_log</code> rows for one plan, so VIP couples and high-volume planners can keep editing.
          </p>
          <div className="mt-3 space-y-3">
            <div><Label>Wedding plan id</Label><Input value={planId} onChange={(e) => setPlanId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" /></div>
            <Button type="submit" variant="outline" disabled={busy}>Clear today's edits</Button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">AI questions are capped by counting stored messages, so that limit is not reset here — deleting chat history would be destructive.</p>
        </form>
      </div>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Recent plan edits (Lagos time)</h2>
        <p className="text-xs text-muted-foreground">Last 20 edits that counted against a plan's daily allowance.</p>
        {edits.isLoading && <p className="mt-2 text-sm text-muted-foreground">Loading…</p>}
        {edits.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No edits recorded yet.</p>}
        {!!edits.data?.length && (
          <ul className="mt-2 divide-y divide-border text-sm">
            {edits.data.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{row.wedding_plans?.couple_names ?? row.plan_id}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(row.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })} · {row.user_id.slice(0, 8)}…
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminPage>
  );
}
