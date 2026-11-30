// @vitest-environment node
//
// Runs the real migrations (0000-0008) against an in-process Postgres (PGlite) with
// Supabase's auth/storage stubs, then drives the handover through two signed-in
// accounts to prove RLS gives both of them access.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = [
  "0000_migration.sql",
  "0001_booking_messages.sql",
  "0002_appointments.sql",
  "0003_notifications.sql",
  "0004_vendor_portfolio_services.sql",
  "0005_vendor_reviews.sql",
  "0006_daily_limits.sql",
  "0007_handover_features.sql",
  "0008_plan_handover.sql",
];

// The parts of Supabase the migrations rely on: auth.uid(), auth.users, storage
// policies and the realtime publication.
const SUPABASE_STUB = `
create schema auth;
create schema storage;

create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);
create table storage.buckets (
  id text primary key,
  name text,
  public boolean not null default false
);
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$$;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema storage to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

create publication supabase_realtime;
`;

const PLANNER = "11111111-1111-4111-8111-111111111111";
const COUPLE = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const CATERER = "44444444-4444-4444-8444-444444444444";

let db: PGlite;

async function asUser<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false); set role authenticated;`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
}

async function asAdmin<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  return fn();
}

async function count(sql: string, params: unknown[] = []): Promise<number> {
  const res = await db.query<{ n: number }>(sql, params);
  return Number(res.rows[0].n);
}

async function createUser(id: string, meta: Record<string, unknown>) {
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
    id,
    `${id.slice(0, 4)}@example.ng`,
    JSON.stringify(meta),
  ]);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const file of MIGRATIONS) {
    const sql = readFileSync(join(process.cwd(), "drizzle/migrations", file), "utf8");
    await db.exec(sql);
  }

  await createUser(PLANNER, {
    role: "vendor",
    business_name: "Aso & Co Planners",
    categories: ["Event Planner"],
    social_links: ["https://instagram.com/asoandco"],
  });
  await createUser(COUPLE, { role: "client", full_name: "Ada Obi" });
  await createUser(OTHER, { role: "client", full_name: "Bola Eze" });
  await createUser(CATERER, {
    role: "vendor",
    business_name: "Jollof Kings",
    categories: ["Caterer"],
    social_links: ["https://instagram.com/jollofkings"],
  });

  // Vendors start pending; approve the caterer so the plan can book them.
  await asAdmin(() =>
    db.exec(`
      alter table public.vendors disable trigger vendors_guard;
      update public.vendors set status = 'approved' where user_id = '${CATERER}';
      alter table public.vendors enable trigger vendors_guard;
    `),
  );
}, 120_000);

afterAll(async () => {
  await db?.close();
});

describe("plan handover between a planner and a couple account", () => {
  it("gives both accounts full access to the same plan", async () => {
    // The planner's vendor profile exists and is theirs.
    const plannerVendorId = await asUser(PLANNER, async () => {
      const res = await db.query<{ id: string }>("select id from public.vendors where user_id = $1", [PLANNER]);
      expect(res.rows).toHaveLength(1);
      return res.rows[0].id;
    });

    // Planner creates the plan for the couple (this is the `?client=1` flow).
    const planId = await asUser(PLANNER, async () => {
      const res = await db.query<{ id: string }>(
        `insert into public.wedding_plans (user_id, couple_names, planner_id, wedding_type, total_budget)
         values ($1, 'Ada & Emeka', $2, 'Both', 5000000) returning id`,
        [PLANNER, plannerVendorId],
      );
      return res.rows[0].id;
    });

    await asUser(PLANNER, async () => {
      // The planner can now actually read and edit their own client plan.
      expect(await count("select count(*)::int as n from public.wedding_plans where id = $1", [planId])).toBe(1);
      await db.query(
        "insert into public.budget_items (plan_id, category, description, estimated) values ($1, 'Catering', 'Jollof', 1000000)",
        [planId],
      );
    });

    // Before the handover the couple sees nothing and cannot write to the plan.
    await asUser(COUPLE, async () => {
      expect(await count("select count(*)::int as n from public.wedding_plans")).toBe(0);
      const owned = await db.query<{ owns_plan: boolean }>("select public.owns_plan($1) as owns_plan", [planId]);
      expect(owned.rows[0].owns_plan).toBe(false);
      await expect(
        db.query("insert into public.budget_items (plan_id, category, estimated) values ($1, 'Venue', 10)", [planId]),
      ).rejects.toThrow();
    });

    // Planner creates the single-use handover link.
    const handoff = await asUser(PLANNER, async () => {
      const res = await db.query<{ create_plan_handoff: { code: string; expires_at: string } }>(
        "select public.create_plan_handoff($1)",
        [planId],
      );
      return res.rows[0].create_plan_handoff;
    });
    expect(handoff.code).toMatch(/^[A-Z0-9]{10}$/);

    // The couple can preview the invitation, an unrelated account cannot read the plan.
    await asUser(COUPLE, async () => {
      const res = await db.query<{ plan_handoff_preview: { couple_names: string; planner_name: string; claimed: boolean } }>(
        "select public.plan_handoff_preview($1)",
        [handoff.code.toLowerCase()],
      );
      expect(res.rows[0].plan_handoff_preview.couple_names).toBe("Ada & Emeka");
      expect(res.rows[0].plan_handoff_preview.planner_name).toBe("Aso & Co Planners");
      expect(res.rows[0].plan_handoff_preview.claimed).toBe(false);
    });

    await asUser(OTHER, async () => {
      expect(await count("select count(*)::int as n from public.wedding_plans")).toBe(0);
      await expect(db.query("select public.claim_plan('NOTACODE12')")).rejects.toThrow(/invalid or has already been used/);
    });

    // The couple redeems the link.
    const claimedPlanId = await asUser(COUPLE, async () => {
      const res = await db.query<{ claim_plan: string }>("select public.claim_plan($1)", [handoff.code]);
      return res.rows[0].claim_plan;
    });
    expect(claimedPlanId).toBe(planId);

    // Couple now has full access to the plan and its plan-scoped tables.
    await asUser(COUPLE, async () => {
      expect(await count("select count(*)::int as n from public.wedding_plans where id = $1", [planId])).toBe(1);
      const updated = await db.query<{ couple_user_id: string; handoff_code: string | null }>(
        "update public.wedding_plans set notes = 'Couple edits are allowed' where id = $1 returning couple_user_id, handoff_code",
        [planId],
      );
      expect(updated.rows[0].couple_user_id).toBe(COUPLE);
      expect(updated.rows[0].handoff_code).toBeNull();
      // The code is single use.
      await expect(db.query("select public.claim_plan($1)", [handoff.code])).rejects.toThrow(
        /invalid or has already been used/,
      );
      // Ownership cannot be rewritten from the client, even by a member.
      await expect(
        db.query("update public.wedding_plans set user_id = $1 where id = $2", [COUPLE, planId]),
      ).rejects.toThrow(/Cannot change plan owner/);
      await expect(
        db.query("update public.wedding_plans set couple_user_id = $1 where id = $2", [OTHER, planId]),
      ).rejects.toThrow(/Use the handover link/);
      await db.query("insert into public.tasks (plan_id, name) values ($1, 'Send save-the-dates')", [planId]);
      expect(await count("select count(*)::int as n from public.budget_items where plan_id = $1", [planId])).toBe(1);
    });

    // The planner keeps full access after the handover, and the couple is reported.
    await asUser(PLANNER, async () => {
      expect(await count("select count(*)::int as n from public.wedding_plans where id = $1", [planId])).toBe(1);
      expect(await count("select count(*)::int as n from public.tasks where plan_id = $1", [planId])).toBe(1);
      await db.query("update public.wedding_plans set venue = 'Lekki Garden' where id = $1", [planId]);
    });

    // A third account still sees nothing, including the stored handover code.
    await asUser(OTHER, async () => {
      expect(await count("select count(*)::int as n from public.wedding_plans")).toBe(0);
      const owned = await db.query<{ owns_plan: boolean }>("select public.owns_plan($1) as owns_plan", [planId]);
      expect(owned.rows[0].owns_plan).toBe(false);
    });

    // Bookings and messages created by the planner are shared with the couple.
    const catererVendorId = await asAdmin(async () => {
      const res = await db.query<{ id: string }>("select id from public.vendors where user_id = $1", [CATERER]);
      return res.rows[0].id;
    });
    const bookingId = await asUser(PLANNER, async () => {
      const res = await db.query<{ id: string }>(
        `insert into public.bookings (plan_id, client_id, vendor_id, couple_names, service, service_method)
         values ($1, $2, $3, 'Ada & Emeka', 'Reception catering', 'EVENT/VENUE SERVICE') returning id`,
        [planId, PLANNER, catererVendorId],
      );
      return res.rows[0].id;
    });

    await asUser(COUPLE, async () => {
      expect(await count("select count(*)::int as n from public.bookings where id = $1", [bookingId])).toBe(1);
      await db.query("insert into public.booking_messages (booking_id, sender_id, body) values ($1, $2, 'Can we taste the menu?')", [
        bookingId,
        COUPLE,
      ]);
      await db.query(
        "insert into public.appointments (booking_id, starts_at, type) values ($1, now() + interval '3 days', 'Tasting')",
        [bookingId],
      );
      // The couple acts as the client on shared bookings.
      await db.query("update public.bookings set status = 'CANCELLED' where id = $1", [bookingId]);
    });

    // A completed booking can be reviewed from the couple's account.
    await asAdmin(() =>
      db.exec(`
        alter table public.bookings disable trigger bookings_guard;
        update public.bookings set status = 'COMPLETED' where id = '${bookingId}';
        alter table public.bookings enable trigger bookings_guard;
      `),
    );
    await asUser(COUPLE, async () => {
      const res = await db.query<{ client_id: string }>(
        "insert into public.vendor_reviews (booking_id, vendor_id, rating, comment) values ($1, $2, 5, 'Excellent jollof') returning client_id",
        [bookingId, catererVendorId],
      );
      expect(res.rows[0].client_id).toBe(PLANNER);
    });
  });

  it("refuses an expired handover link", async () => {
    const plannerVendorId = await asAdmin(async () => {
      const res = await db.query<{ id: string }>("select id from public.vendors where user_id = $1", [PLANNER]);
      return res.rows[0].id;
    });
    const planId = await asUser(PLANNER, async () => {
      const res = await db.query<{ id: string }>(
        "insert into public.wedding_plans (user_id, couple_names, planner_id) values ($1, 'Ngozi & Tunde', $2) returning id",
        [PLANNER, plannerVendorId],
      );
      return res.rows[0].id;
    });
    const code = await asUser(PLANNER, async () => {
      const res = await db.query<{ create_plan_handoff: { code: string } }>("select public.create_plan_handoff($1)", [planId]);
      return res.rows[0].create_plan_handoff.code;
    });

    await asAdmin(() =>
      db.exec(`
        alter table public.wedding_plans disable trigger wedding_plans_guard;
        update public.wedding_plans set handoff_expires_at = now() - interval '1 day' where id = '${planId}';
        alter table public.wedding_plans enable trigger wedding_plans_guard;
      `),
    );

    await asUser(OTHER, async () => {
      await expect(db.query("select public.claim_plan($1)", [code])).rejects.toThrow(/expired/);
    });
  });

  it("does not let a non-member create a handover link", async () => {
    const plan = await asAdmin(async () => {
      const res = await db.query<{ id: string }>("select id from public.wedding_plans limit 1");
      return res.rows[0].id;
    });
    await asUser(OTHER, async () => {
      await expect(db.query("select public.create_plan_handoff($1)", [plan])).rejects.toThrow(/Not your plan/);
    });
  });
});
