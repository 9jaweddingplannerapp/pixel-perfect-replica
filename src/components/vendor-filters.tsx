import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NG_STATES } from "@/lib/ng";
import { POPULAR_CATEGORIES, PRICE_TIERS, tierLabel, type PriceTier } from "@/lib/vendor-search";

export type Filters = {
  q?: string;
  category?: string;
  state?: string;
  city?: string;
  area?: string;
  date?: string;
  priceTier?: PriceTier;
  minRating?: number;
  verifiedOnly?: boolean;
};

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

/** Typing updates a local draft; the query only runs once the planner pauses. */
export const KEYWORD_DEBOUNCE_MS = 350;

const PILL = "rounded-full border px-3 py-1 text-xs transition-colors";
const PILL_ON = "border-primary bg-primary text-primary-foreground";
const PILL_OFF = "border-border text-muted-foreground hover:border-gold hover:text-foreground";

type PlanLocation = { state?: string | null; city?: string | null; coupleNames?: string | null } | null | undefined;

/** Filter bar for the public directory and the in-plan vendor search. */
export function VendorFilters({
  value,
  onChange,
  categories,
  planLocation,
  resultCount,
  resultNoun = "vendors",
}: {
  value: Filters;
  onChange: (f: Filters) => void;
  categories: string[];
  planLocation?: PlanLocation;
  resultCount?: number;
  resultNoun?: string;
}) {
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [more, setMore] = useState(false);
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });

  // The search query key follows `value.q`. The input drives this draft so a full word
  // costs one query instead of one per keystroke; chip resets flow back into the draft.
  const [keyword, setKeyword] = useState(value.q ?? "");
  useEffect(() => { setKeyword(value.q ?? ""); }, [value.q]);
  useEffect(() => {
    const typed = keyword.trim();
    if (typed === (value.q ?? "")) return;
    const timer = setTimeout(() => onChange({ ...value, q: typed || undefined }), KEYWORD_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keyword, value, onChange]);

  const popular = POPULAR_CATEGORIES.filter((c) => categories.length === 0 || categories.includes(c));
  const filteredCategories = useMemo(
    () => categories.filter((c) => c.toLowerCase().includes(categorySearch.trim().toLowerCase())),
    [categories, categorySearch],
  );

  const chips: { key: keyof Filters; label: string; clear: Filters[keyof Filters] }[] = [];
  if (value.q) chips.push({ key: "q", label: `“${value.q}”`, clear: undefined });
  if (value.category) chips.push({ key: "category", label: value.category, clear: undefined });
  if (value.state) chips.push({ key: "state", label: value.state, clear: undefined });
  if (value.city) chips.push({ key: "city", label: value.city, clear: undefined });
  if (value.area) chips.push({ key: "area", label: value.area, clear: undefined });
  if (value.date) chips.push({ key: "date", label: `Free ${value.date}`, clear: undefined });
  if (value.priceTier) chips.push({ key: "priceTier", label: tierLabel(value.priceTier) ?? value.priceTier, clear: undefined });
  if (value.minRating) chips.push({ key: "minRating", label: `${value.minRating}★ and up`, clear: undefined });
  if (value.verifiedOnly) chips.push({ key: "verifiedOnly", label: "Verified only", clear: undefined });

  const advancedActive = [value.state, value.city, value.area, value.date, value.priceTier, value.minRating, value.verifiedOnly].filter(Boolean).length;
  const canMatchLocation = !!(planLocation?.state || planLocation?.city);

  function matchLocation() {
    if (!planLocation) return;
    set({ state: planLocation.state ?? undefined, city: planLocation.city ?? undefined });
  }

  function reset() {
    setKeyword("");
    onChange({});
    setCategorySearch("");
    setShowAllCategories(false);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search vendors by name or keyword"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Search by name, speciality or keyword — small chops, aso oke, halal…"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {canMatchLocation && (
            <Button variant="outline" size="sm" onClick={matchLocation} className="gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-gold" />
              Match my wedding location
            </Button>
          )}
          {chips.length > 0 && (
            <Button variant="ghost" size="sm" onClick={reset}>Reset</Button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Popular categories">
        {popular.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={value.category === c}
            onClick={() => set({ category: value.category === c ? undefined : c })}
            className={`${PILL} ${value.category === c ? PILL_ON : PILL_OFF}`}
          >
            {c}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowAllCategories((open) => !open)}
          className={`${PILL} ${PILL_OFF} inline-flex items-center gap-1`}
          aria-expanded={showAllCategories}
        >
          All categories {showAllCategories ? <X className="h-3 w-3" /> : "+"}
        </button>
      </div>

      {showAllCategories && (
        <div className="mt-2 rounded-xl border border-border bg-secondary/30 p-3">
          <Input
            autoFocus
            aria-label="Search categories"
            value={categorySearch}
            onChange={(e) => setCategorySearch(e.target.value)}
            placeholder="Search categories — alaga, aso ebi, cake, venue…"
            className="h-8 text-xs"
          />
          <div className="mt-2 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
            {filteredCategories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={value.category === c}
                onClick={() => set({ category: value.category === c ? undefined : c })}
                className={`${PILL} ${value.category === c ? PILL_ON : PILL_OFF}`}
              >
                {c}
              </button>
            ))}
            {filteredCategories.length === 0 && <p className="text-xs text-muted-foreground">No category matches “{categorySearch}”.</p>}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setMore((open) => !open)}
        aria-expanded={more}
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        {more ? "Hide filters" : "More filters"}
        {advancedActive > 0 && <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-foreground">{advancedActive}</span>}
      </button>

      {more && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-muted-foreground">
            State
            <select aria-label="State" className={selectClass} value={value.state ?? ""} onChange={(e) => set({ state: e.target.value || undefined })}>
              <option value="">All states</option>
              {NG_STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            City
            <Input placeholder="e.g. Lekki" value={value.city ?? ""} onChange={(e) => set({ city: e.target.value || undefined })} />
          </label>
          <label className="text-xs text-muted-foreground">
            Service area
            <Input placeholder="e.g. Ikeja" value={value.area ?? ""} onChange={(e) => set({ area: e.target.value || undefined })} />
          </label>
          <label className="text-xs text-muted-foreground">
            Available on
            <Input type="date" value={value.date ?? ""} onChange={(e) => set({ date: e.target.value || undefined })} />
          </label>
          <label className="text-xs text-muted-foreground">
            Price tier
            <select aria-label="Price tier" className={selectClass} value={value.priceTier ?? ""} onChange={(e) => set({ priceTier: (e.target.value || undefined) as PriceTier | undefined })}>
              <option value="">Any budget</option>
              {PRICE_TIERS.map((t) => <option key={t.id} value={t.id}>{t.symbol} {t.label} — {t.hint}</option>)}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Minimum rating
            <select aria-label="Minimum rating" className={selectClass} value={value.minRating ?? ""} onChange={(e) => set({ minRating: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">Any rating</option>
              <option value="3">3★ and up</option>
              <option value="4">4★ and up</option>
              <option value="5">5★ only</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              aria-pressed={!!value.verifiedOnly}
              onClick={() => set({ verifiedOnly: value.verifiedOnly ? undefined : true })}
              className={`${PILL} h-9 w-full ${value.verifiedOnly ? PILL_ON : PILL_OFF}`}
            >
              Verified vendors only
            </button>
          </div>
          <div className="flex items-end">
            <Button variant="outline" className="h-9 w-full" onClick={reset} disabled={chips.length === 0}>Reset all</Button>
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Active</span>
          {chips.map((chip) => (
            <span key={chip.key} className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">
              {chip.label}
              <button type="button" aria-label={`Remove ${chip.label}`} onClick={() => set({ [chip.key]: undefined } as Partial<Filters>)}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button type="button" onClick={reset} className="text-xs font-semibold text-primary underline">Reset all</button>
        </div>
      )}

      {resultCount != null && (
        <p className="mt-2 text-xs text-muted-foreground">
          <strong className="text-foreground">{resultCount}</strong> {resultNoun} found
          {value.state || value.city ? ` in ${[value.city, value.state].filter(Boolean).join(", ")}` : ""}
          {value.category ? ` for ${value.category}` : ""}.
        </p>
      )}
    </div>
  );
}
