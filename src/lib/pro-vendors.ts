import { supabase } from "@/integrations/supabase/client";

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
