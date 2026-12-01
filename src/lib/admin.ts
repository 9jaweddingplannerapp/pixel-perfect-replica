import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Count = { label: string; count: number };

export type PlatformAnalytics = {
  generated_at: string;
  north_star_target: number;
  totals: {
    couples: number;
    vendors: number;
    approved_vendors: number;
    pending_vendors: number;
    declined_vendors: number;
    planners: number;
    plans: number;
    active_plans: number;
    linked_couples: number;
    bookings: number;
    confirmed_bookings: number;
    completed_bookings: number;
    gmv: number;
    received: number;
    confirmed_this_week: number;
    ai_messages_today: number;
    plan_edits_today: number;
  };
  monthly: { month: string; bookings: number; confirmed: number; gmv: number; received: number }[];
  wedding_types: Count[];
  statuses: Count[];
  states: Count[];
  categories: Count[];
  booking_services: Count[];
};

/** Platform-wide metrics, aggregated server-side by get_platform_analytics(). */
export function usePlatformAnalytics() {
  return useQuery({
    queryKey: ["platform-analytics"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_platform_analytics");
      if (error) throw error;
      return data as unknown as PlatformAnalytics;
    },
  });
}

export function naira(n: number | null | undefined) {
  return `₦${Math.round(Number(n ?? 0)).toLocaleString("en-NG")}`;
}

export function compactNaira(n: number | null | undefined) {
  const value = Number(n ?? 0);
  if (value >= 1_000_000_000) return `₦${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `₦${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `₦${(value / 1_000).toFixed(0)}k`;
  return naira(value);
}

/** Downloads rows as CSV without any server round-trip beyond the query itself. */
export function downloadCsv(filename: string, headers: string[], rows: (string | number | null)[][]) {
  const escape = (value: string | number | null) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [headers, ...rows].map((row) => row.map(escape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
