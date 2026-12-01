import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, CalendarDays, MapPin, Users, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PublicPage, PageTitle } from "@/components/page";
import { Button } from "@/components/ui/button";
import { money, niceDate } from "@/lib/ng";
import { readClaimResult, readInviteProposal } from "@/lib/external-invites";

export const Route = createFileRoute("/invites/$token")({
  head: () => ({
    meta: [
      { title: "Wedding request — 9Ja Wedding Planner" },
      { name: "description", content: "Review an official wedding brief and claim the job on 9Ja Wedding Planner." },
      { property: "og:title", content: "You have a wedding request" },
      { property: "og:description", content: "See the date, location and budget, then accept in one tap." },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [claimed, setClaimed] = useState<{ businessName: string; createdProfile: boolean } | null>(null);
  const [closed, setClosed] = useState(false);

  const proposal = useQuery({
    queryKey: ["external-invite", token],
    enabled: token.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_external_invite", { _token: token });
      if (error) throw error;
      return readInviteProposal(data);
    },
  });

  const status = proposal.data?.status;

  // First open is the delivery receipt the planner sees as "Viewed".
  useEffect(() => {
    if (status !== "sent") return;
    void supabase.rpc("mark_external_invite_viewed", { _token: token }).then(() => {
      qc.invalidateQueries({ queryKey: ["external-invite", token] });
    });
  }, [status, token, qc]);

  async function claim() {
    setBusy(true);
    const { data, error } = await supabase.rpc("claim_external_invite", { _token: token });
    setBusy(false);
    if (error) return toast.error(error.message);
    const result = readClaimResult(data);
    if (!result.ok) return toast.error(result.error ?? "This request could not be claimed.");
    setClaimed({ businessName: result.businessName ?? "", createdProfile: result.createdProfile });
    toast.success("Request claimed. The planner has been notified.");
    qc.invalidateQueries();
  }

  async function decline() {
    setBusy(true);
    const { error } = await supabase.rpc("decline_external_invite", { _token: token });
    setBusy(false);
    if (error) return toast.error(error.message);
    setClosed(true);
    qc.invalidateQueries({ queryKey: ["external-invite", token] });
  }

  if (proposal.isLoading) {
    return (
      <PublicPage>
        <div className="mx-auto max-w-xl px-4 py-16 text-muted-foreground">Opening your wedding request…</div>
      </PublicPage>
    );
  }

  if (proposal.error) {
    return <Message title="We could not open this request" body={proposal.error.message} />;
  }

  if (!proposal.data) {
    return (
      <Message
        title="This request link is not valid"
        body="The link may have expired or been replaced. Ask the planner to send a fresh request."
      />
    );
  }

  const p = proposal.data;

  if (claimed || p.claimed) {
    return (
      <PublicPage>
        <PageTitle eyebrow="Request claimed" title={`You're on the job, ${claimed?.businessName || p.vendorName}`}>
          {claimed?.createdProfile
            ? "We created your vendor profile from this listing. Add photos and packages so couples can find you — an admin approves new profiles."
            : "This request is linked to your vendor profile. The planner can now see that you accepted."}
        </PageTitle>
        <div className="mx-auto max-w-md space-y-3 px-4 pb-16">
          <div className="rounded-2xl border border-border bg-card p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold text-primary"><BadgeCheck className="h-4 w-4" /> Keep the conversation here</p>
            <p className="mt-1 text-muted-foreground">
              Reply from your dashboard so the brief, the price you agreed and the milestone receipts stay in one place.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link to={user ? "/vendor" : "/login"} search={user ? undefined : { redirect: `/invites/${token}` }}>
              Open my vendor dashboard
            </Link>
          </Button>
        </div>
      </PublicPage>
    );
  }

  if (closed || p.status === "declined") {
    return (
      <Message
        title="This request is closed"
        body={`${p.plannerName} has been told you are not available. New requests are sent to your number when a planner needs ${p.category.toLowerCase()}.`}
      />
    );
  }

  const location = [p.venue, p.city, p.state].filter(Boolean).join(", ") || "Location to be confirmed";

  return (
    <PublicPage>
      <PageTitle eyebrow="Official wedding request" title={`${p.category} for ${p.coupleNames}`}>
        {p.plannerName} sent this brief through 9Ja Wedding Planner. Hi {p.vendorName} — the money and the details are below.
      </PageTitle>

      <div className="mx-auto max-w-2xl space-y-4 px-4 pb-16">
        <div className="rounded-2xl border border-gold/50 bg-gold/10 p-5">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold-foreground">
            <Wallet className="h-4 w-4" /> Client budget allocated
          </p>
          <p className="mt-1 font-display text-3xl font-semibold">
            {p.budgetAllocated && p.budgetAllocated > 0 ? money(p.budgetAllocated, p.currency) : "Open — quote on the brief"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Service: {p.category}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Detail icon={<CalendarDays className="h-4 w-4 text-gold" />} label="Wedding date" value={niceDate(p.weddingDate)} />
          <Detail icon={<MapPin className="h-4 w-4 text-gold" />} label="Location" value={location} />
          <Detail icon={<Users className="h-4 w-4 text-gold" />} label="Expected guests" value={p.guestCount ? `${p.guestCount} guests` : "Not stated"} />
          <Detail icon={<BadgeCheck className="h-4 w-4 text-gold" />} label="Requested by" value={p.plannerName} />
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Requirements</p>
          <p className="mt-2 whitespace-pre-wrap text-sm">{p.requirements}</p>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Checking your account…</p>
        ) : user ? (
          <div className="space-y-2">
            <Button className="w-full" onClick={claim} disabled={busy}>
              {busy ? "Claiming…" : "Accept request & open a chat with the planner"}
            </Button>
            <Button variant="ghost" className="w-full" onClick={decline} disabled={busy}>
              Not available — decline politely
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Accepting links this job to your vendor profile. Planner contact details and the tracked chat open after you accept.
            </p>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <p className="text-sm">
              Sign in to claim this job in one tap. New here? Create a free vendor account — we already have your business
              name, category and city from this request.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link to="/login" search={{ redirect: `/invites/${token}` }}>Sign in to claim</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/register/vendor">Create a vendor account</Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              After creating your account, open this link again to claim the request.
            </p>
          </div>
        )}
      </div>
    </PublicPage>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{icon} {label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <PublicPage>
      <PageTitle eyebrow="Wedding request" title={title}>{body}</PageTitle>
      <div className="mx-auto flex max-w-md justify-center px-4 pb-16">
        <Button asChild variant="outline">
          <Link to="/vendors">Browse the vendor directory</Link>
        </Button>
      </div>
    </PublicPage>
  );
}
