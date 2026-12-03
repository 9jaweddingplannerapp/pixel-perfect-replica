# Pages, legal copy and platform settings

The public legal pages, the landing page copy and the company pages (About, How It Works,
Contact) are data, not hard-coded JSX. Migration `0023` adds three tables and seeds the legal
and landing rows; `0024` seeds the company pages. The admin portal edits them; the public
site reads the same rows through row-level security.

## Tables

| Table | Purpose |
| :--- | :--- |
| `content_pages` | One row per public page: `slug`, `title`, `group_name`, `nav_label`, `nav_location` (`header` / `footer` / `none`), `summary`, `sort`, `published` |
| `content_sections` | The blocks of a page: `key`, `kind` (`hero`, `text`, `features`, `cards`, `cta`), `eyebrow`, `heading`, `body`, `cta_label`, `cta_href`, `sort`, `enabled` |
| `platform_settings` | Site-wide values as JSON: support email, support hours, footer tagline, footer legal note, legal “last updated” date |

Access:

- Anonymous and signed-in visitors may read published pages, enabled sections of a published
  page, and every platform setting. Nothing private lives in these tables.
- Only `system_admin` may insert, update or delete. The policies are `has_role(auth.uid(),
  'system_admin')` checks on the tables themselves, matching how categories are managed.
- `updated_at` is trigger-owned (`content_touch`), so the legal pages can show a real date.

## Seeded content

Six legal pages, all in the `Legal` group and linked from the footer:

1. Privacy Policy — what is collected, who can see it (including the booking-scoped vendor
   phone), retention and NDPA rights.
2. Terms of Service — plans, bookings, “payments are recorded, not held”, vendor conduct,
   acceptable use, liability and Lagos jurisdiction.
3. Cookie Policy — session and preference storage only; no advertising cookies.
4. Payment & Refund Policy — the 50/30/20 split, refunds agreed between couple and vendor,
   disputes, and “no platform fee today”.
5. Vendor Terms — listing accuracy, 40-second verification, contact privacy, payouts,
   portfolio content and suspension.
6. Data Protection Notice — lawful basis, hosting, breach handling and the NDPC route.

The landing page (`home`) seeds four sections: `hero`, `features` (four cards), `join`
(three cards with buttons) and `closing` (CTA band). The hero image stays in the route
(`src/assets/hero-couple.jpg`) because it is a bundled asset, not copy.

Three company pages, all in the `Company` group and reachable at their own route:

| Slug | URL | Sections |
| :--- | :--- | :--- |
| `about` | `/about` | `intro` (hero: eyebrow, title, intro line) and `story` (three paragraphs) |
| `how-it-works` | `/how-it-works` | `intro` (hero), `steps` (features: four numbered cards) and `cta` (the PLAN MY WEDDING button) |
| `contact` | `/contact` | `intro` (hero) and `channels` (cards: label, value, note, optional link) |

Their routes keep the original layout (centred page title, two-column step grid, contact
tiles) and fall back to the same copy in code if a row is deleted, because the header links
to them permanently. The contact form, the social pills and the `mailto:` hand-off stay in
`src/routes/contact.tsx`; they are behaviour, not copy. Social links stay in
`src/lib/contact.ts` because the footer renders the same list.

Section bodies are plain text with two conventions, both parsed and tested in
`src/lib/content.ts`:

- **Legal copy** — one paragraph per line, and any run of lines starting with `- ` becomes
  one bullet list (`describeBody`).
- **Feature/card copy** — one card per line as `Title | Text | Button label | /href`
  (`parseCards`). Only the title is required.

## Public surfaces

| Route | What it renders |
| :--- | :--- |
| `/` | Hero and every other enabled section of `home`, in `sort` order. Falls back to the built-in copy if the row is missing |
| `/legal` | The published `Legal` pages, grouped and linked |
| `/legal/$slug` | One page: title, summary, last-updated date and its sections |
| `/about`, `/how-it-works`, `/contact` | The `intro` section as the page title, then the remaining sections in `sort` order in that page's layout |
| `/$slug` | Any other published page whose public URL is its own slug — a page created in the admin editor, for example |
| `/p/$slug` | A page whose slug is already an app route (`vendors`, `plans`, `login`…), so it cannot own `/vendors` but still has a public URL |
| Header | The built-in links plus every published `header`-nav page, deduped by path |
| Footer | Tagline and legal note from `platform_settings`; one grouped list of footer-nav pages |

`src/routes/$slug.tsx` is the catch-all for pages that have no route of their own, so a
page created in the editor renders instead of 404ing. Its loader throws `notFound()` only
when the page is genuinely missing, unpublished or belongs at another URL; a query that
*failed* (a cold database, a network blip) is left to bubble up to the route's
error panel, which offers “Try again”. An outage must never tell a visitor their page does
not exist.

`rendersAtSlug(page, slug)` requires the page to be published, its slug to match the URL
segment, and `contentPath(page)` to be that same `/<slug>` path. Legal pages therefore stay
at `/legal/<slug>` only, and the landing page stays at `/`; an unknown slug, a draft, or a
legal slug typed at the top level gets the site's 404. The seeded Company routes keep their
own layouts because TanStack ranks a static route (`/about`) above the dynamic one.

**Reserved slugs.** `RESERVED_SLUGS` in `src/lib/content.ts` lists the top-level URLs the
app itself serves (`vendors`, `plans`, `login`, `register`, `admin`, `legal`, `vendor`,
`settings`, `p`, `claim`, `invites`, the two password routes). A page may hold one of those
slugs, but the built-in route always answers first, so `contentPath()` publishes it at
`/p/<slug>` instead and `src/routes/p.$slug.tsx` renders it there with
`rendersAtPrefixedSlug()`. `/about`, `/how-it-works` and `/contact` are *not* reserved: they
are content pages with a route of their own, so they keep `/<slug>`. The admin editor warns
while the slug is typed, shows the URL the page will be published at, and repeats the warning
on any existing page whose slug collides, so a page is never created onto a route that would
hide it.

The generic layout shows the page's `hero` as the title block (falling back to the page
title and summary), `text` sections as prose, `features` and `cards` as a card grid, and
`cta` as the emerald band; there is no per-page layout beyond that.

Every page's `<head>` is built from the same rows by `contentMeta()` in `src/lib/content.ts`:
`/legal/$slug` uses the page title and summary, and `/` uses the hero heading and body (a
trailing full stop is trimmed, and the site name is appended once). A route loader primes
`contentPageQuery(slug)` so the server-rendered head already carries the real copy; if the
page fails to load, the route keeps its static fallback meta and the page still renders.

`SiteHeader` renders the built-in route list (`Home`, `About`, `How It Works`, `Vendors`,
`Contact`) and then every published page with `nav_location = 'header'`, in `sort` order
(`headerNavPages()`), skipping any path the built-in list already covers so a page promoted
to the header is never listed twice. Header pages render through the router `Link` — `/`,
`/about`, `/how-it-works`, `/contact`, `/legal/$slug`, `/p/$slug` for a reserved slug and the
catch-all `/$slug` — so every page navigates client-side like the built-in links. The compact header has no overflow menu,
so a long list wraps rather than collapsing.

`SiteFooter` reads `useContentNav()` + `usePlatformSettings()` and groups the footer-nav
pages by their group name.

## Admin editor

`/admin/content` — **Platform → Pages & content**:

- Pages grouped by `group_name` with their publish state and nav location.
- Page form: title, group, nav label, nav location, sort, published, summary. The slug is
  fixed once created because it is the public URL.
- Section forms: kind, eyebrow, heading, body, button label and link, sort, enabled, delete.
- “New page” and “Add a section” create rows; the section key must be lowercase with dashes.
- Platform settings: each row edits its JSON value. Plain text must stay quoted; invalid JSON
  is rejected before the update.

Saving invalidates `content-page`, `content-pages`, `content-nav` and `platform-settings`, so
the public site and the editor agree on the next render.

## Verification

- `npx vitest run src/lib/content.test.ts` — group order, nav filtering, card parsing,
  paragraph/bullet rendering, enabled-section ordering, page paths, `rendersAtSlug`
  (company page and admin-created page accepted; legal, landing, draft and mismatched slug
  refused), setting fallbacks.
- Server-render probe: a temporary published page inserted through the admin tables answered
  `200` at `/<slug>` with its title in `<title>` and its body as the description;
  `/no-such-page` and a bare legal slug answered `404`. The temporary page was deleted.
- Reserved-slug probe: a temporary published page with the slug `vendors` answered `200` at
  `/p/vendors` with its own `<title>`, while `/vendors` kept the built-in vendor directory;
  after deletion `/p/vendors` answered `404`. `/p/about` answered `404` because `about`
  renders at `/about` (`200`). The temporary page and its section were deleted (live counts
  back to 10 pages / 42 sections).
- A failed content query was not simulated; the loader now lets the error through to
  `ContentPageError` instead of converting it to `notFound()` (reviewed in code, not exercised).
- `npx drizzle-kit check` and `npm run build` after the migration snapshot.
- Live probe (rolled back): the seeded pages count, a section body, and an anon read of a
  draft page being refused.
- Not checked: a browser click-through of the admin editor or the legal pages.
