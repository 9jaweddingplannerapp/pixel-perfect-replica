import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, MapPin, Sparkles, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { Filters } from "./vendor-filters";
import { effectiveTier, ratingLabel, summariseRatings, PUBLIC_VENDOR_COLUMNS, type RatingSummary } from "@/lib/vendor-search";
import { fetchProVendorIds, PRO_VENDOR_QUERY_KEY, PRO_VENDOR_STALE_MS } from "@/lib/pro-vendors";

export type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];
export type RatedVendor = VendorRow & { rating?: RatingSummary | null; pro?: boolean };

async function fetchRatingSummaries(ids: string[]): Promise<Map<string, RatingSummary>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.from("vendor_reviews").select("vendor_id, rating").in("vendor_id", ids);
  if (error) throw error;
  return summariseRatings(data ?? []);
}

/** Ratings for cards rendered outside the search (saved vendors), one query per list. */
export function useVendorRatings(ids: string[]) {
  const key = [...ids].sort().join(",");
  return useQuery({
    queryKey: ["vendor-ratings", key],
    enabled: ids.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => Object.fromEntries(await fetchRatingSummaries(ids)) as Record<string, RatingSummary>,
  });
}

export function useVendorSearch(f: Filters) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["vendors", f],
    queryFn: async () => {
      let q = supabase.from("vendors").select(PUBLIC_VENDOR_COLUMNS).eq("status", "approved").order("business_name");
      if (f.category) q = q.contains("categories", [f.category]);
      if (f.state) q = q.eq("state", f.state);
      if (f.city) q = q.ilike("city", `%${f.city}%`);
      if (f.area) q = q.ilike("service_areas", `%${f.area}%`);
      if (f.verifiedOnly) q = q.eq("social_verified", true);
      if (f.q?.trim()) {
        const term = f.q.trim().replace(/[%,()]/g, " ");
        q = q.or(`business_name.ilike.%${term}%,description.ilike.%${term}%,service_areas.ilike.%${term}%,price_range.ilike.%${term}%,city.ilike.%${term}%`);
      }
      if (f.date) {
        // Dates the vendor blocked as booked off-platform are hidden from that day's search.
        const { data: busy, error: busyError } = await supabase.from("vendor_busy_dates").select("vendor_id").eq("date", f.date);
        if (busyError) throw busyError;
        const ids = [...new Set((busy ?? []).map((b) => b.vendor_id))];
        if (ids.length) q = q.not("id", "in", `(${ids.join(",")})`);
      }
      const { data, error } = await q;
      if (error) throw error;

      // One review query for the whole page keeps every card's stars and the rating
      // filter on the same numbers.
      // The public column list omits phone and other private fields, so the rows are narrower
      // than the table type; every field the card renders is in the list.
      const found = (data ?? []) as unknown as VendorRow[];
      const summaries = await fetchRatingSummaries(found.map((v) => v.id));
      // Vendor Pro sorts to the top. `pro_vendor_ids()` exposes ids only, so no billing data
      // reaches the public search, and the answer is cached — refining a filter or typing a
      // keyword must not ask the database who is Pro again.
      const proIds = new Set(
        await qc.ensureQueryData({
          queryKey: PRO_VENDOR_QUERY_KEY,
          queryFn: fetchProVendorIds,
          staleTime: PRO_VENDOR_STALE_MS,
        }),
      );
      let rows: RatedVendor[] = found.map((v) => ({
        ...v,
        rating: summaries.get(v.id) ?? null,
        pro: proIds.has(v.id),
      }));

      if (f.priceTier) rows = rows.filter((v) => effectiveTier(v) === f.priceTier);
      if (f.minRating) rows = rows.filter((v) => (v.rating?.average ?? 0) >= f.minRating!);
      // Stable sort, so the Pro group keeps the business-name order and the rest follows.
      rows.sort((a, b) => Number(!!b.pro) - Number(!!a.pro));
      return rows;
    },
  });
}

function Stars({ average }: { average: number }) {
  const filled = Math.round(average);
  return (
    <span className="flex shrink-0" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${n <= filled ? "fill-gold text-gold" : "text-muted-foreground/40"}`}
        />
      ))}
    </span>
  );
}

export function VendorCard({
  v,
  rating,
  children,
}: {
  v: VendorRow;
  rating?: RatingSummary | null;
  children?: ReactNode;
}) {
  const summary = rating ?? (v as RatedVendor).rating ?? null;
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-elegant">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-emerald font-display text-xl text-gold">{v.business_name[0]}</div>
        <div className="min-w-0">
          <Link to="/vendors/$vendorId" params={{ vendorId: v.id }} className="block truncate font-display text-xl font-semibold hover:text-primary">{v.business_name}</Link>
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{[v.city, v.state].filter(Boolean).join(", ") || "Location not set"}</p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {(v as RatedVendor).pro && (
          <span className="inline-flex items-center gap-1 rounded-full bg-gold/25 px-2 py-0.5 text-[11px] font-semibold">
            <Sparkles className="h-3.5 w-3.5" /> Pro
          </span>
        )}
        {v.social_verified && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
            <BadgeCheck className="h-3.5 w-3.5" /> Verified
          </span>
        )}
        {summary?.count ? (
          <span className="inline-flex items-center gap-1.5" aria-label={ratingLabel(summary)}>
            <Stars average={summary.average} />
            <span className="text-xs font-semibold">{summary.average.toFixed(1)}</span>
            <span className="text-xs text-muted-foreground">({summary.count})</span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">No reviews yet</span>
        )}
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
