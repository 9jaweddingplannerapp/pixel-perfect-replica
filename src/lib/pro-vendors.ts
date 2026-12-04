import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isEntitlementActive, VENDOR_PRO_TIERS } from "@/lib/entitlements";

/**
 * Which vendors are on Vendor Pro. `pro_vendor_ids()` returns ids only, so no billing data
 * reaches the public search. The answer changes when an admin records or revokes a tier, not
 * when a couple refines a filter, so it is cached: one RPC per stale window instead of one per
 * search (and never one per keystroke).
 */
export const PRO_VENDOR_QUERY_KEY = ["pro-vendor-ids"] as const;
export const PRO_VENDOR_STALE_MS = 5 * 60 * 1000;

export async function fetchProVendorIds(): Promise<string[]> {
  const { data, error } = await supabase.rpc("pro_vendor_ids");
  // A missing RPC or a transient failure must not break search: it just means no boost.
  if (error) return [];
  return (data ?? []) as string[];
}

/**
 * The admin desks show who is actually paying, so they read the entitlement rows themselves
 * (the `system_admin` SELECT policy allows it) rather than the ids-only public RPC: the tier
 * and the paid-until date are what tell an admin why a vendor is being boosted.
 */
export const ADMIN_PRO_QUERY_KEY = ["admin-vendor-pro"] as const;
export const ADMIN_PRO_STALE_MS = 60_000;

export type ProTierRow = { user_id: string; tier: string; status: string; expires_at: string | null };
export type ProTier = { tier: string; expiresAt: string | null };

export async function fetchProTierRows(): Promise<ProTierRow[]> {
  const { data, error } = await supabase
    .from("user_entitlements")
    .select("user_id, tier, status, expires_at")
    .in("tier", VENDOR_PRO_TIERS);
  if (error) throw error;
  return (data ?? []) as ProTierRow[];
}

export function useVendorProTiers() {
  return useQuery({
    queryKey: ADMIN_PRO_QUERY_KEY,
    queryFn: fetchProTierRows,
    staleTime: ADMIN_PRO_STALE_MS,
  });
}

/** The live Pro tier for one account; when several are live, the one paid furthest wins. */
export function proTierFor(
  rows: ProTierRow[] | undefined,
  userId: string | null | undefined,
): ProTier | null {
  if (!userId) return null;
  const live = (rows ?? [])
    .filter((row) => row.user_id === userId && isEntitlementActive(row))
    .sort((a, b) => (b.expires_at ?? "").localeCompare(a.expires_at ?? ""));
  return live[0] ? { tier: live[0].tier, expiresAt: live[0].expires_at } : null;
}
