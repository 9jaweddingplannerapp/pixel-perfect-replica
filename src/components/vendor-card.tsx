import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Filters } from "./vendor-filters";

export function useVendorSearch(f: Filters) {
  return useQuery({
    queryKey: ["vendors", f],
    queryFn: async () => {
      let q = supabase.from("vendors").select("*").eq("status", "approved").order("business_name");
      if (f.category) q = q.contains("categories", [f.category]);
      if (f.state) q = q.eq("state", f.state);
      if (f.city) q = q.ilike("city", `%${f.city}%`);
      if (f.area) q = q.ilike("service_areas", `%${f.area}%`);
      if (f.date) {
        // Dates the vendor blocked as booked off-platform are hidden from that day's search.
        const { data: busy, error: busyError } = await supabase.from("vendor_busy_dates").select("vendor_id").eq("date", f.date);
        if (busyError) throw busyError;
        const ids = [...new Set((busy ?? []).map((b) => b.vendor_id))];
        if (ids.length) q = q.not("id", "in", `(${ids.join(",")})`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
}

export function VendorCard({ v, children }: { v: { id: string; business_name: string; categories: string[]; city: string | null; state: string | null; description: string | null; price_range: string | null }; children?: ReactNode }) {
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

