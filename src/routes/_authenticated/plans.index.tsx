import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, MapPin, Calendar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/page";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/")({
  head: () => ({ meta: [{ title: "My Wedding Plans — 9Ja Wedding Planner" }, { name: "description", content: "Your wedding plans." }, { property: "og:title", content: "My Wedding Plans" }, { property: "og:description", content: "Your wedding plans." }] }),
  component: Plans,
});

function Plans() {
  const { data, isLoading } = useQuery({
    queryKey: ["plans-full"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wedding_plans").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Welcome</p>
          <h1 className="text-4xl font-semibold">MY WEDDING PLANS</h1>
        </div>
        <Button asChild><Link to="/plans/new"><Plus /> New plan</Link></Button>
      </div>
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {data?.map((p) => (
          <Link key={p.id} to="/plans/$planId" params={{ planId: p.id }} className="group overflow-hidden rounded-2xl border border-border bg-card shadow-elegant">
            <div className="bg-gradient-emerald px-5 py-6 text-primary-foreground">
              <p className="font-display text-3xl font-semibold group-hover:text-gold">{p.couple_names}</p>
              {p.hashtag && <p className="text-sm text-gold">{p.hashtag.startsWith("#") ? p.hashtag : `#${p.hashtag}`}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><Calendar className="h-4 w-4" />{niceDate(p.wedding_date)}</span>
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{[p.city, p.state].filter(Boolean).join(", ") || "—"}</span>
              <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{p.status}</span>
            </div>
          </Link>
        ))}
      </div>
      {data && data.length === 0 && <Empty title="No wedding plans yet">Create your first plan to unlock budget, AI planning, vendors and more.</Empty>}
    </div>
  );
}
