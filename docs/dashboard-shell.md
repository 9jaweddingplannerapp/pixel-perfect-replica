# Workspace shell & dashboard navigation

The signed-in area used to share the marketing header (`SiteHeader`) and a horizontally
scrolling ribbon of pills per plan. This document describes the replacement: a dedicated
workspace shell, a hamburger drawer available on every screen size, and the pages the
navigation points at.

## Layout of the authenticated area

```
src/routes/_authenticated/route.tsx        -> <DashboardShell />
src/components/dashboard-shell.tsx         -> header, drawer, plan nav, unread badges
src/routes/_authenticated/plans.$planId.tsx -> plan banner + sidebar/chip navigation
```

`DashboardShell` renders the sticky emerald header, a left `Sheet` drawer, and the page
body. It is used by every route under `_authenticated`, so the marketing links (Home,
About, How It Works, Contact) no longer appear inside the workspace.

### Header (`DashboardHeader`)

| Element | Behaviour |
| --- | --- |
| Hamburger (`☰`) | Opens the workspace drawer on all screen sizes. |
| Logo | Returns to `/plans`. |
| Role pill | `Couple workspace`, `Vendor studio` or `Administrator`. |
| Plan switcher | Native select of the user's plans; navigates to `/plans/$planId`. Hidden below `md`. |
| `+ Add expense` | Jumps to the open plan's budget page. |
| Messages icon | Links to the plan inbox, with a badge of unread messages from vendors (`booking_messages.read_at is null`, sender != you). RLS limits the count to bookings you take part in. |
| Bell | Existing `NotificationBell` (realtime + mark-all-read). |
| Avatar | Email, role, plans, account settings, help and sign out. |

### Drawer (`DrawerNav`)

Top to bottom: current-wedding card (couple names, hashtag, date, days to go), workspace
links (my plans, find vendors, vendor studio for vendors, admin for admins, account
settings), then the plan section groups when a plan is open, then the support block with
the official email, support hours and hotline placeholder.

Group order mirrors the planning workflow:

1. **Planning suite** — overview, AI advisor, budget, checklist, guests (+ aso ebi),
   day-of timeline, aso ebi tracker.
2. **Vendors & bookings** — find vendors, bookings & chat, appointments & calendar,
   messages inbox.
3. **Documents & handover** — wedding team, plan details & handover.

### Mobile bottom tab bar (`MobileTabBar`)

Below `lg` a fixed tab bar sits at the bottom of the viewport (above the home indicator,
via `env(safe-area-inset-bottom)`) with five primary destinations:

- **Inside a plan:** Overview, Vendors, Budget (raised centre action), Messages (unread
  badge), Account.
- **Outside a plan:** Plans, Vendors, New plan (raised centre action), Messages (unread
  badge), Account.

The centre slot is a raised gold circle (`-mt-3`, 48px) so the primary action reads first.
The Messages tab is always a real inbox: the open plan's messages, otherwise the primary
then first plan's, otherwise the vendor studio for vendors, otherwise `/plans`. It shows a
red unread count from `useUnreadMessages()`.

Active items take the primary colour. `<main>` gets matching bottom padding so the page
footer and last cards are never hidden behind the bar, and the bar disappears at `lg`
where the sidebar rail takes over. The full menu — including timeline, aso ebi,
appointments and handover — stays one tap away on the header hamburger.

### Notification bell on the dark header

`NotificationBell` accepts a `className` and the workspace header passes
`text-primary-foreground hover:bg-primary-foreground/10`, so the bell is white on the
emerald gradient with the same soft translucent hover as the messages icon. The popup
stays `bg-card text-foreground` and the unread badge stays `bg-destructive`; the public
`SiteHeader` keeps its default light-surface styling.

### Inside a plan

`plans.$planId.tsx` no longer renders the pill ribbon. It shows a banner with the couple
names, hashtag, date, type/status, a countdown card and two progress bars (checklist and
budget paid). Below it, navigation is a sticky left rail on `lg+` and a horizontal chip
row on smaller screens. The same list (`PLAN_NAV`) drives the drawer and the rail, so the
two can never drift apart.

## Pages built for the blueprint

| Route | Purpose |
| --- | --- |
| `/plans` | Hub: workspace stats, countdown cards with checklist and budget progress, empty state with tradition starters and planner-code redemption, header dialog to redeem a handover code. |
| `/plans/new?tradition=yoruba` | Plan form pre-filled from `src/lib/traditions.ts` (Yoruba, Igbo, Hausa/Northern, Niger Delta, Inter-tribal, White only). |
| `/plans/$planId/messages` | Central inbox: every booking conversation in one list with last message and unread count, full thread using the existing `BookingChat`. |
| `/plans/$planId/calendar` | Unified appointment agenda for the plan, grouped by day with upcoming first, mark done/cancel and deep links to the booking. |
| `/plans/$planId/timeline` | Day-of programme builder split by ceremony (Traditional, White Wedding, Reception, Other) with a one-click Nigerian starter programme, confirm checkboxes and completion progress. |
| `/plans/$planId/aso-ebi` | Aso ebi packages per family group with price, quantity, amount paid, computed balance and distribution status (Pending / Delivered / Picked up). |
| `/settings` | Profile (name, phone, state, city) backed by `profiles`, password reset email, planner-code entry point and vendor studio link. |

## Database

Migration `0012_timeline_and_aso_ebi` adds two plan-scoped tables:

- `plan_timeline` — `plan_id`, `ceremony`, `title`, `start_time`, `duration_minutes`,
  `owner`, `notes`, `done`, `sort_order`.
- `aso_ebi_packages` — `plan_id`, `name`, `family_group`, `fabric`, `price`, `quantity`,
  `amount_paid`, `distribution_status`, `notes`.

Both enable RLS with four `owns_plan(plan_id)` policies (select/insert/update/delete),
grant nothing to `anon`, and grant CRUD to `authenticated` only. `src/integrations/supabase/types.ts`
and the drizzle journal/snapshot are updated alongside the SQL.

## Supporting modules

- `src/lib/traditions.ts` — tradition starters used by the plans hub.
- `src/lib/wedding-program.ts` — starter day-of programme per wedding type, sorting and
  time formatting.
- `src/lib/ng.ts` — `daysUntil()` shared by the shell, plan banner and hub cards.

## Not included in this pass

- Nothing writes to a couple's email preferences; there is no email settings table yet.
- The calendar reads appointments only — creating one still happens from a booking, which
  keeps the booking guard (`bookings_guard`) as the single source of truth for status.
- The external vendor mailbox and payment tracker already existed and are unchanged.
