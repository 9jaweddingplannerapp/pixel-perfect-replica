import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { NG_STATES } from "@/lib/ng";

export type Filters = { category?: string; state?: string; city?: string; area?: string; date?: string };

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendor_categories").select("name").order("sort");
      if (error) throw error;
      return data.map((d) => d.name);
    },
    staleTime: 60 * 60 * 1000,
  });
}

export const selectClass = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";

export function VendorFilters({ value, onChange, categories }: { value: Filters; onChange: (f: Filters) => void; categories: string[] }) {
  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
      <select aria-label="Category" className={selectClass} value={value.category ?? ""} onChange={(e) => onChange({ ...value, category: e.target.value || undefined })}>
        <option value="">All categories</option>
        {categories.map((c) => <option key={c}>{c}</option>)}
      </select>
      <select aria-label="State" className={selectClass} value={value.state ?? ""} onChange={(e) => onChange({ ...value, state: e.target.value || undefined })}>
        <option value="">All states</option>
        {NG_STATES.map((s) => <option key={s}>{s}</option>)}
      </select>
      <Input placeholder="City" value={value.city ?? ""} onChange={(e) => onChange({ ...value, city: e.target.value || undefined })} />
      <Input placeholder="Service area" value={value.area ?? ""} onChange={(e) => onChange({ ...value, area: e.target.value || undefined })} />
      <label className="text-xs text-muted-foreground">
        Available on
        <Input type="date" value={value.date ?? ""} onChange={(e) => onChange({ ...value, date: e.target.value || undefined })} />
      </label>
    </div>
  );
}
