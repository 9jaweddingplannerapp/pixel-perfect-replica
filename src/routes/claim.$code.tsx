import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PublicPage, PageTitle } from "@/components/page";
import { Button } from "@/components/ui/button";
import { normalizeHandoffCode } from "@/lib/plan-handoff";
import { niceDate } from "@/lib/ng";

type Preview = {
  plan_id: string;
  couple_names: string;
  wedding_date: string | null;
  wedding_type: string | null;
  planner_name: string | null;
  expires_at: string | null;
  claimed: boolean;
  expired: boolean;
};

export const Route = createFileRoute("/claim/$code")({
  head: () => ({
    meta: [
      { title: "Join a wedding plan — 9Ja Wedding Planner" },
      { name: "description", content: "Link a wedding plan your Event Planner created to your own account." },
      { property: "og:title", content: "Join a wedding plan" },
      { property: "og:description", content: "Link your wedding plan to your own account." },
    ],
  }),
  component: ClaimPage,
});

function ClaimPage() {
  const { code: rawCode } = Route.useParams();
  const code = normalizeHandoffCode(rawCode);
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const preview = useQuery({
    queryKey: ["plan-handoff", code],
    enabled: !!user && code.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("plan_handoff_preview", { _code: code });
      if (error) throw error;
      return (data as Preview | null) ?? null;
    },
  });

  async function claim() {
    setBusy(true);
    const { data, error } = await supabase.rpc("claim_plan", { _code: code });
    setBusy(false);
    if (error) return toast.error(error.message);
    const planId = data as string | null;
    if (!planId) return toast.error("This handover link could not be used.");
    await qc.invalidateQueries();
    toast.success("This wedding plan is now on your account");
    navigate({ to: "/plans/$planId", params: { planId } });
  }

  if (loading) {
    return (
      <PublicPage>
        <div className="mx-auto max-w-xl px-4 py-16 text-muted-foreground">Checking your account…</div>
      </PublicPage>
    );
  }

  if (!user) {
    return (
      <PublicPage>
        <PageTitle eyebrow="Plan handover" title="Sign in to join this plan">
          Your Event Planner has shared a wedding plan with you. Sign in with your own account to link it — then you can
          manage the budget, guests, checklist and bookings together.
        </PageTitle>
        <div className="mx-auto flex max-w-md flex-wrap justify-center gap-3 px-4 pb-16">
          <Button asChild>
            <Link to="/login" search={{ redirect: `/claim/${code}` }}>Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/register/couple">Create an account</Link>
          </Button>
        </div>
        <p className="mx-auto max-w-md px-4 pb-16 text-center text-sm text-muted-foreground">
          New here? Create your account, then open this handover link again to join the plan.
        </p>
      </PublicPage>
    );
  }

  if (preview.isLoading) {
    return (
      <PublicPage>
        <div className="mx-auto max-w-xl px-4 py-16 text-muted-foreground">Looking up the handover link…</div>
      </PublicPage>
    );
  }

  if (preview.error) {
    return <Message title="We could not open this link" body={preview.error.message} />;
  }

  if (!preview.data) {
    return (
      <Message
        title="This handover link is not valid"
        body="It may have been used already. Ask your Event Planner to send a new handover link."
      />
    );
  }

  if (preview.data.claimed) {
    return <Message title="This plan is already linked" body="A couple account has already joined this wedding plan." />;
  }

  if (preview.data.expired) {
    return (
      <Message
        title="This handover link has expired"
        body="Handover links last seven days. Ask your Event Planner to create a new one from their vendor dashboard."
      />
    );
  }

  return (
    <PublicPage>
      <PageTitle eyebrow="Plan handover" title={preview.data.couple_names}>
        {preview.data.planner_name ? `${preview.data.planner_name} invited you to manage this plan with them.` : "You have been invited to manage this plan."}
      </PageTitle>
      <div className="mx-auto max-w-md space-y-4 px-4 pb-16">
        <div className="rounded-2xl border border-border bg-card p-5 text-sm">
          <p><span className="text-muted-foreground">Wedding:</span> {preview.data.wedding_type ?? "—"}</p>
          <p><span className="text-muted-foreground">Date:</span> {niceDate(preview.data.wedding_date)}</p>
          <p><span className="text-muted-foreground">Planner:</span> {preview.data.planner_name ?? "Not assigned"}</p>
          <p><span className="text-muted-foreground">Link expires:</span> {niceDate(preview.data.expires_at)}</p>
        </div>
        <Button className="w-full" onClick={claim} disabled={busy}>
          {busy ? "Linking…" : "Link this plan to my account"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          You keep full access to the plan alongside your Event Planner. The link can only be used once.
        </p>
      </div>
    </PublicPage>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <PublicPage>
      <PageTitle eyebrow="Plan handover" title={title}>
        {body}
      </PageTitle>
      <div className="mx-auto flex max-w-md justify-center px-4 pb-16">
        <Button asChild variant="outline">
          <Link to="/plans">Go to my wedding plans</Link>
        </Button>
      </div>
    </PublicPage>
  );
}
