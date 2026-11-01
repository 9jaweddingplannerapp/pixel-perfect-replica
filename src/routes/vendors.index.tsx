import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PublicPage, PageTitle, Empty } from "@/components/page";
import { VendorFilters, useCategories, type Filters } from "@/components/vendor-filters";

export const Route = createFileRoute("/vendors/")({
  head: () => ({
    meta: [
      { title: "Find Wedding Vendors in Nigeria — 9Ja Wedding Planner" },
      { name: "description", content: "Search approved event planners, caterers, makeup artists, photographers, MCs and more by city and state." },
      { property: "og:title", content: "Find Nigerian wedding vendors" },
      { property: "og:description", content: "Search approved wedding vendors by category, city and state." },
    ],
  }),
  component: VendorsPage,
});

export function useVendorSearch(f: Filters) {
  return useQuery({
    queryKey: ["vendors", f],
    queryFn: async () => {
      let q = supabase.from("vendors").select("*").eq("status", "approved").order("business_name");
      if (f.category) q = q.contains("categories", [f.category]);
      if (f.state) q = q.eq("state", f.state);
      if (f.city) q = q.ilike("city", `%${f.city}%`);
      if (f.area) q = q.ilike("service_areas", `%${f.area}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
}

export function VendorCard({ v, children }: { v: { id: string; business_name: string; categories: string[]; city: string | null; state: string | null; description: string | null; price_range: string | null }; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-elegant">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-emerald font-display text-xl text-gold">{v.business_name[0]}</div>
        <div className="min-w-0">
          <Link to="/vendors/$vendorId" params={{ vendorId: v.id }} className="block truncate font-display text-xl font-semibold hover:text-primary">{v.business_name}</Link>
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{[v.city, v.state].filter(Boolean).join(", ") || "Location not set"}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {v.categories.map((c) => <span key={c} className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{c}</span>)}
      </div>
      {v.description && <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{v.description}</p>}
      {v.price_range && <p className="mt-2 text-sm font-medium">From the vendor: {v.price_range}</p>}
      {children && <div className="mt-4 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

function VendorsPage() {
  const [f, setF] = useState<Filters>({});
  const cats = useCategories();
  const { data, isLoading, error } = useVendorSearch(f);
  return (
    <PublicPage>
      <PageTitle eyebrow="Vendors" title="Find your wedding vendors">Only approved, registered vendors appear here.</PageTitle>
      <div className="mx-auto max-w-6xl px-4">
        <VendorFilters value={f} onChange={setF} categories={cats.data ?? []} />
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading && <p className="text-muted-foreground">Loading vendors…</p>}
          {error && <p className="text-destructive">Couldn't load vendors. Please try again.</p>}
        </div>
        {data && data.length === 0 && <Empty title="No vendors match yet">Try a different category or location. New vendors are joining and being reviewed.</Empty>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data?.map((v) => <VendorCard key={v.id} v={v} />)}
        </div>
      </div>
    </PublicPage>
  );
}
