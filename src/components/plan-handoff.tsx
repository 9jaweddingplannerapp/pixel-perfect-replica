import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Copy, Link2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { handoffPath, handoffState } from "@/lib/plan-handoff";
import { niceDate } from "@/lib/ng";

type Props = {
  planId: string;
  coupleUserId: string | null;
  code: string | null;
  expiresAt: string | null;
  onCreated?: () => void;
};

// Planner side of the handover: create a single-use link and show the couple's status.
export function PlanHandoffCard({ planId, coupleUserId, code, expiresAt, onCreated }: Props) {
  const [created, setCreated] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const state = handoffState(created ? { handoff_code: created.code, handoff_expires_at: created.expiresAt } : { couple_user_id: coupleUserId, handoff_code: code, handoff_expires_at: expiresAt });

  async function createLink() {
    setBusy(true);
    const { data, error } = await supabase.rpc("create_plan_handoff", { _plan: planId });
    setBusy(false);
    if (error) return toast.error(error.message);
    const result = data as { code: string; expires_at: string } | null;
    if (!result) return toast.error("The handover link could not be created.");
    setCreated({ code: result.code, expiresAt: result.expires_at });
    onCreated?.();
    toast.success("Handover link created. Send it to the couple.");
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Handover link copied");
    } catch {
      toast.error("Copy the link from the field above.");
    }
  }

  if (state.status === "claimed") {
    return (
      <p className="mt-3 flex items-start gap-2 rounded-xl bg-accent px-3 py-2 text-xs text-accent-foreground">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        The couple's account is linked and can manage this plan with you.
      </p>
    );
  }

  if (state.status === "pending") {
    const link = handoffPath(state.code, typeof window === "undefined" ? "" : window.location.origin);
    return (
      <div className="mt-3 space-y-2 rounded-xl border border-dashed border-border px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold">Couple access</p>
        <div className="flex flex-wrap gap-2">
          <Input readOnly value={link} className="h-8 flex-1 min-w-0 text-xs" onFocus={(e) => e.currentTarget.select()} />
          <Button size="sm" variant="outline" onClick={() => copy(link)}>
            <Copy className="h-3.5 w-3.5" /> Copy
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Single use, expires {niceDate(state.expiresAt)}. The couple signs in with their own account and opens it to link the
          plan.
        </p>
      </div>
    );
  }

  if (state.status === "expired") {
    return (
      <div className="mt-3 space-y-2 rounded-xl border border-dashed border-border px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold">Couple access</p>
        <p className="text-xs text-muted-foreground">The last handover link expired before it was used.</p>
        <Button size="sm" variant="outline" onClick={createLink} disabled={busy}>
          <Link2 className="h-3.5 w-3.5" /> {busy ? "Creating…" : "Create a new link"}
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border px-3 py-2">
      <p className="text-xs text-muted-foreground">Give the couple their own account access to this plan.</p>
      <Button size="sm" variant="outline" onClick={createLink} disabled={busy}>
        <Link2 className="h-3.5 w-3.5" /> {busy ? "Creating…" : "Hand over to couple"}
      </Button>
    </div>
  );
}
