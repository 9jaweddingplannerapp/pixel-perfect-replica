# Client vendor search

The couple-facing vendor search now shares one filter bar between the public directory
(`/vendors`) and a wedding plan's vendor tab (`/plans/$planId/vendors`), covering both
the registered platform vendors and the external directory.

## Filters (`src/components/vendor-filters.tsx`)

`Filters` carries:

| Filter | Behaviour |
| :--- | :--- |
| `q` | Keyword over business name, description, service areas, city and price text (`ilike`). |
| `category` | Quick-tap pills for popular categories plus a searchable "All categories" picker driven by `vendor_categories`. |
| `state`, `city`, `area` | Location, under **More filters**. |
| `date` | Hides vendors with a blackout on that date (`vendor_busy_dates` view). |
| `priceTier` | Budget / Moderate / Luxury. |
| `minRating` | 3★, 4★ or 5★, from an average of `vendor_reviews`. |
| `verifiedOnly` | `vendors.social_verified = true`. |

The bar shows dismissible chips for every active filter, a "Reset all" button, an
optional "Match my wedding location" shortcut, and a live result count such as
"14 vendors found in Lekki, Lagos for Photographer".

Zero-result states use `emptySearchHint()` (`src/lib/vendor-search.ts`), which names the
filter most worth loosening instead of a generic message.

## Price tiers

`vendors.price_tier` (migration `0016`) is an explicit `budget | moderate | luxury`
choice set on the vendor **Profile** tab. For vendors who have not set it, search parses
`price_range` in `effectiveTier()`:

- under ₦500,000 → budget
- ₦500,000 – ₦2.5m → moderate
- above ₦2.5m → luxury

Unit prices ("per plate", "% of budget", "per set") are deliberately not inferred,
because they are not comparable across categories. The filter matches explicit tiers
first, then inferred ones.

## In-plan smart context

Opening a plan's vendor tab pre-fills state and city from `wedding_plans.state` / `city`
(`autoLocation`). A banner reads "Showing vendors in your wedding location: Lekki, Lagos"
with **Show all Nigeria**, and switches back with **Match my wedding location**. The same
filter state drives the external directory tab, which ignores rating and verification
(those listings are not vetted).

## Data access

Search only reads approved vendors. Ratings are aggregated client-side from
`vendor_reviews` (public read policy) for the vendors already in the result set, and
blackout dates come from the narrow public `vendor_busy_dates` view — the private
reason column is never exposed.
