import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { chatWithPlanner } from "@/lib/ai.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DailyUsageMeter } from "@/components/daily-usage";
import { useMyEntitlements } from "@/components/entitlements";
import { hasCouplePass } from "@/lib/entitlements";
import { DAILY_AI_QUESTIONS, parseUsage } from "@/lib/usage";

export const Route = createFileRoute("/_authenticated/plans/$planId/ai")({ component: AiPage });

const STARTER = "Create my complete wedding plan: overview, required vendor categories, timeline, checklist, guest-planning guidance, payment schedule guidance, cost-saving tips, Nigerian cultural considerations and next steps. Do not include a budget table — I will use my Budget tab for figures.";

function AiPage() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const chat = useServerFn(chatWithPlanner);
  // A live Wedding Pass removes the daily AI cap in the database; the meter says so too.
  const entitlements = useMyEntitlements();
  const unlimited = hasCouplePass(entitlements.data);
  const [convId, setConvId] = useState<string | undefined>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const convs = useQuery({
    queryKey: ["convs", planId],
    queryFn: async () => (await supabase.from("ai_conversations").select("*").eq("plan_id", planId).order("updated_at", { ascending: false })).data ?? [],
  });
  const msgs = useQuery({
    queryKey: ["msgs", convId],
    enabled: !!convId,
    queryFn: async () => (await supabase.from("ai_messages").select("*").eq("conversation_id", convId!).order("created_at")).data ?? [],
  });
  const usage = useQuery({
    queryKey: ["usage", planId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_usage_today", { _plan: planId });
      if (error) throw error;
      return parseUsage(data);
    },
  });

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      const r = await chat({ data: { planId, conversationId: convId, message } });
      setConvId(r.conversationId);
      setText("");
      qc.invalidateQueries({ queryKey: ["msgs", r.conversationId] });
      qc.invalidateQueries({ queryKey: ["convs", planId] });
      qc.invalidateQueries({ queryKey: ["usage", planId] });
    } catch (e) {
      toast.error((e as Error).message || "AI is unavailable right now.");
    } finally {
      setBusy(false);
    }
  }

  async function del(id: string) {
    await supabase.from("ai_conversations").delete().eq("id", id);
    if (convId === id) setConvId(undefined);
    qc.invalidateQueries({ queryKey: ["convs", planId] });
  }

  return (
    <div className="space-y-4">
      {usage.data && <DailyUsageMeter used={usage.data.ai} limit={DAILY_AI_QUESTIONS} noun="AI questions" unlimited={unlimited} />}
      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        <aside className="space-y-2">
          <Button className="w-full" variant="outline" onClick={() => setConvId(undefined)}><Plus /> New conversation</Button>
          {convs.data?.map((c) => (
            <div key={c.id} className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm ${c.id === convId ? "bg-accent" : "hover:bg-muted"}`}>
              <button className="flex-1 truncate text-left" onClick={() => setConvId(c.id)}>{c.title}</button>
              <button aria-label="Delete" onClick={() => del(c.id)}><Trash2 className="h-3.5 w-3.5 text-muted-foreground" /></button>
            </div>
          ))}
        </aside>
        <section className="flex min-h-[60vh] flex-col rounded-2xl border border-border bg-card">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {!convId && (
              <div className="text-center">
                <p className="font-display text-2xl">Your AI wedding planner</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Uses your saved plan details. It gives planning ideas, traditional protocol advice and vendor tips — your
                  real figures stay in the Budget tab.
                </p>
                <Button variant="gold" className="mt-4" disabled={busy} onClick={() => send(STARTER)}>Generate my full wedding plan</Button>
              </div>
            )}
            {msgs.data?.map((m) => (
              <div key={m.id} className={m.role === "user" ? "ml-auto max-w-[85%] rounded-2xl bg-primary px-4 py-2 text-sm text-primary-foreground" : "prose prose-sm max-w-none"}>
                {m.role === "user" ? m.content : <ReactMarkdown>{m.content}</ReactMarkdown>}
              </div>
            ))}
            {busy && <p className="animate-pulse text-sm text-muted-foreground">Planning… this can take a little while.</p>}
          </div>
          <form className="flex gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a follow-up question…" />
            <Button type="submit" disabled={busy || !text.trim()}>Send</Button>
          </form>
        </section>
      </div>
    </div>
  );
}
