# Sign-up paths, in-app activation and workspace switching

Nigeria's wedding market is full of double roles: the caterer planning her own wedding,
the planner whose spouse runs a decor business, the couple who also sell aso ebi. One
account should cover all of it, and the sign-up screen should say so.

This is the implementation record for the three-way role selector, in-app workspace
activation, the workspace switcher and the sign-in landing preference.

## 1. What was wrong

- The homepage sent `PLAN MY WEDDING` and the "For couples" card straight to
  `/register/couple`, so a visitor never saw that planner and vendor sign-up existed.
- `/register/couple`, `/register/vendor` and `/register/planner` were isolated pages with
  no way to switch between them.
- Nothing explained that the choice only sets the **primary** workspace, and that other
  roles can be activated later without a second email address.

## 2. Sign-up: one selector everywhere

`src/components/register-roles.tsx` holds the single description of the three journeys:

| Role key | Tab label | What it unlocks |
| :--- | :--- | :--- |
| `couple` | Couple | Budget, countdown, checklist, guests/Aso Ebi, vendor booking |
| `planner` | Event Planner | Multiple client wedding plans, handover codes, vendor coordination |
| `vendor` | Wedding Vendor | Portfolio, service prices, booking requests, calendar, chat, payouts |

- `RoleTabs` renders the three-way toggle and is shown at the top of **all four** pages
  (`/register`, `/register/couple`, `/register/vendor`, `/register/planner`), with the
  current one marked `aria-selected`.
- `RoleNote` is the guidance banner: *this is your primary workspace when you sign in; you
  can switch workspaces or activate another role later from your profile menu.*
- `RoleCards` is the hub version on `/register`, listing each role with its unlocks.

The homepage now presents all three paths: hero buttons **Plan my wedding** /
**Join as an event planner** / **List my business**, and three action cards.

## 3. Activating a workspace on an existing account (migration `0019`)

Sign-up is no longer the only way to get a vendor or planner workspace.

`activate_vendor_workspace(_business_name, _category, _planner, _city, _state, _phone)`
is a `SECURITY DEFINER` function granted to `authenticated` only:

1. Requires a signed-in user.
2. If the account already owns a vendor profile it returns it and re-inserts the `vendor`
   role if needed — the call is idempotent, so the UI can retry safely.
3. Otherwise it inserts the same `pending` vendor row a signup creates: business name,
   one category, city/state/phone, `service_areas` seeded from the city.
4. `_planner = true` forces the `Event Planner` category, matching `/register/planner`.
5. Grants the `vendor` role, which is what unlocks `/vendor` and the studio in the
   profile menu.

It has to be a definer function because `vendors` deliberately has **no INSERT policy** for
clients — onboarding rows are written by the signup trigger. The row stays `pending`
until reviewed, and the profile is completed (description, social links, payout account,
CAC/packages) on the vendor profile exactly like a signup row.

`WorkspaceActivation` (`src/components/workspace-activation.tsx`) is the dialog: choose
service business or event planning, name, category, city/state and phone. On success it
reloads into `/vendor` so the new role is picked up by the auth context.

## 4. Switching inside the app

The current workspace is derived from the URL, never stored separately, so the chrome can
never disagree with the page:

```text
/admin*  → Administrator
/vendor* → Vendor studio
anything else (plans, vendors, settings) → Couple workspace
```

`workspaceForPath()` in `src/lib/workspaces.ts` does this; the header badge, drawer and
profile menu all read it.

| Surface | Behaviour |
| :--- | :--- |
| Header badge | Prints the workspace for the current URL instead of always "Vendor studio" for vendors. |
| Profile menu | A **Workspace** section lists *Couple workspace* and *Vendor studio* with a **Current** badge. Accounts with one role get **List a business / become a planner** (opens the activation dialog); vendors also get **Plan my own wedding** → `/plans/new`. |
| Drawer | A "Viewing: …" banner with **Switch to Couple workspace** / **Switch to Vendor studio**. Couple-only accounts see a hint that a business workspace can be added from the profile menu. |
| Mobile tab bar | Contextual: in the vendor studio the five tabs are Bookings, Calendar, Payments, Services and Account; in the couple suite they stay Plans, Vendors, New plan, Messages, Account. |

### Deep-linkable vendor tabs

The mobile vendor tabs point at `/vendor?tab=bookings|calendar|payments|services`. The
vendor route validates `tab` against `VENDOR_TABS`, defaults to `bookings`, refuses
`clients` for non-planner accounts, and keeps the URL in sync when a tab is tapped so a
refresh or a shared link opens the same tab.

## 5. Default landing workspace

`profiles.default_workspace` (`couple` | `vendor`, default `couple`) is the stored
preference. `/settings` → **Workspaces & primary role** shows every role on the account,
lets the user pick the sign-in landing, and links to the vendor profile for payout
details and planner credentials; accounts without a business workspace get the activation
dialog there too.

Sign-in resolves the destination through `landingPath(roles, defaultWorkspace)`: the
preference only wins when the account actually has the `vendor` role, so a stale
preference cannot dead-end on a locked page. Handover links (`?redirect=…`) still take
priority.

## 6. Data access and limits

- `default_workspace` is protected by the existing own-profile RLS; there is no definer
  RPC for it and no way to change another account's preference.
- Activation only ever creates a row owned by `auth.uid()` and never touches bookings,
  plans or another vendor's profile.
- Admin (`system_admin`) is not a sign-up choice and is never offered as a landing
  workspace.
- A planner activation still needs CAC number, years and packages filled in on the vendor
  profile; the dialog says so instead of pretending they are collected.
- Removing a role is not offered: no self-service downgrade, so a vendor cannot orphan a
  business that has bookings.

## Verification

- `npm run build`, `npx tsc --noEmit`, `npx drizzle-kit check` (20 migrations).
- Live catalog: `profiles.default_workspace` present (`text`, NOT NULL, default `couple`),
  check constraint for the two values, and `activate_vendor_workspace` ACL =
  postgres/authenticated/service_role only.
- Rolled-back probe on a real profile with no vendor row: first call returned
  `created: true`, a `pending` vendor in `Caterer`/`Lekki`, and exactly one `vendor` role;
  a second call returned `created: false`, kept the original business name and still left
  one vendor row.
- Not checked: a signed-in click-through of the new tabs, drawer banner, mobile bar and
  activation dialog in a browser (no browser session was used).
