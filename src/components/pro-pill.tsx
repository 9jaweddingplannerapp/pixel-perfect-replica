import { BadgeCheck } from "lucide-react";
import { niceDate } from "@/lib/ng";
import type { ProTier } from "@/lib/pro-vendors";

/**
 * Vendor Pro as the admin desks show it: the paid tier and the date it runs out, plus a note
 * when a paid vendor is not in public search because the account is not approved yet.
 */
export function ProPill({ pro, boosted = true }: { pro: ProTier; boosted?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-xs font-semibold">
        <BadgeCheck className="h-3 w-3" />
        {pro.tier === "vendor_pro_annual" ? "Pro · annual" : "Pro · monthly"}
        {pro.expiresAt ? ` · until ${niceDate(pro.expiresAt)}` : ""}
      </span>
      {!boosted && <span className="text-[11px] text-muted-foreground">paid, not in search until approved</span>}
    </span>
  );
}
