/**
 * Columns readable with the public anon key. `phone` is deliberately absent: migration `0022`
 * removes it from the anon grant so the number cannot be scraped and used to move a booking
 * conversation off-platform. Signed-in users keep the full table grant (RLS still applies).
 */
export const PUBLIC_VENDOR_COLUMNS =
  "id, business_name, categories, city, state, service_areas, description, social_links, price_range, price_tier, status, social_verified, years_experience, planning_packages, cac_number, created_at";

export type PriceTier = "budget" | "moderate" | "luxury";

export const PRICE_TIERS: { id: PriceTier; label: string; symbol: string; hint: string }[] = [
  { id: "budget", label: "Budget", symbol: "₦", hint: "Under ₦500,000" },
  { id: "moderate", label: "Moderate", symbol: "₦₦", hint: "₦500,000 – ₦2.5m" },
  { id: "luxury", label: "Luxury", symbol: "₦₦₦", hint: "Above ₦2.5m" },
];

// Quick-tap categories for the first filter row. Any of these may be missing from the
// database taxonomy; the picker filters against the live list.
export const POPULAR_CATEGORIES = [
  "Caterer",
  "Decorator",
  "Photographer",
  "Videographer",
  "MC",
  "Makeup Artist",
  "Event Planner",
  "DJ",
];

export type RatingSummary = { average: number; count: number };

/** Folds visible reviews into one average per vendor for cards and the rating filter. */
export function summariseRatings(reviews: { vendor_id: string; rating: number }[]): Map<string, RatingSummary> {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const review of reviews) {
    const current = totals.get(review.vendor_id) ?? { sum: 0, count: 0 };
    totals.set(review.vendor_id, { sum: current.sum + review.rating, count: current.count + 1 });
  }
  const summaries = new Map<string, RatingSummary>();
  for (const [id, total] of totals) summaries.set(id, { average: total.sum / total.count, count: total.count });
  return summaries;
}

export function ratingLabel(rating: RatingSummary | null | undefined): string {
  if (!rating?.count) return "No reviews yet";
  return `Rated ${rating.average.toFixed(1)} out of 5 from ${rating.count} review${rating.count === 1 ? "" : "s"}`;
}

export function tierLabel(tier: PriceTier | undefined): string | null {
  return PRICE_TIERS.find((t) => t.id === tier)?.label ?? null;
}

function parseAmount(raw: string, suffix?: string): number | null {
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = suffix?.toLowerCase();
  if (unit === "m") return value * 1_000_000;
  if (unit === "k") return value * 1_000;
  return value;
}

/**
 * Best-effort tier for vendors that have not declared one. Unit prices ("per plate",
 * "% of budget", "per set") are not comparable across categories, so they return null.
 */
export function inferTierFromPriceRange(range: string | null | undefined): PriceTier | null {
  if (!range) return null;
  if (/per plate|per guest|per set|per person|%/i.test(range)) return null;

  const amounts: number[] = [];
  for (const match of range.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*([mk])?/gi)) {
    const amount = parseAmount(match[1], match[2]);
    if (amount != null) amounts.push(amount);
  }
  if (!amounts.length) return null;

  const low = Math.min(...amounts);
  if (low < 500_000) return "budget";
  if (low < 2_500_000) return "moderate";
  return "luxury";
}

export function effectiveTier(v: { price_tier?: string | null; price_range?: string | null }): PriceTier | null {
  if (v.price_tier === "budget" || v.price_tier === "moderate" || v.price_tier === "luxury") return v.price_tier;
  return inferTierFromPriceRange(v.price_range);
}

/** Human hint for a zero-result search, named after the filter most worth loosening. */
export function emptySearchHint(filters: {
  q?: string;
  category?: string;
  state?: string;
  city?: string;
  area?: string;
  date?: string;
  priceTier?: PriceTier;
  minRating?: number;
  verifiedOnly?: boolean;
}): string {
  if (filters.q) return `Nothing matched “${filters.q}”. Try a shorter keyword like “jollof”, “aso oke” or “halal”.`;
  if (filters.priceTier) return "No vendors in that price tier here. Try another tier or clear the location.";
  if (filters.minRating) return "No vendors with that rating yet. Lower the rating or clear other filters.";
  if (filters.verifiedOnly) return "No verified vendors match. Turn off “Verified only” to include pending verifications.";
  if (filters.category && (filters.state || filters.city)) return "That category is thin in this location. Try a nearby state or show all of Nigeria.";
  if (filters.date) return "Every vendor is booked or unavailable on that date. Try another date.";
  if (filters.category) return "No vendors in that category yet. Try another category or search by keyword.";
  if (filters.state || filters.city) return "No vendors in this location yet. Show all of Nigeria to widen the search.";
  return "No vendors match yet. New businesses join every week.";
}
