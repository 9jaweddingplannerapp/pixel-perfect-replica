import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Link2, ShieldQuestion } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { checkVendorLinks } from "@/lib/social-check.functions";
import { checkVerdict, summariseChecks, type LinkCheck } from "@/lib/social-check";
import { niceDate } from "@/lib/ng";

/**
 * "Check my links" on the vendor profile. The server fetches each saved link and stores the
 * result, so the Verified badge no longer rests on a URL that never loaded.
 */
export function LinkCheckPanel({ vendorId, links }: { vendorId: string; links: string[] }) {
  const run = useServerFn(checkVendorLinks);
  const [busy, setBusy] = useState(false);

  const stored = useQuery({
    queryKey: ["vendor-link-checks", vendorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendor_link_checks")
        .select("url, reachable, status_code, checked_at")
        .eq("vendor_id", vendorId)
        .order("checked_at", { ascending: false });
      if (error) throw error;
      return data as { url: string; reachable: boolean; status_code: number | null; checked_at: string }[];
    },
  });

  const checks: LinkCheck[] = (stored.data ?? []).map((row) => ({
    url: row.url,
    reachable: row.reachable,
    status: row.status_code,
  }));
  const summary = summariseChecks(checks);
  const lastChecked = stored.data?.[0]?.checked_at ?? null;

  async function check() {
    if (links.length === 0) return toast.error("Save a social or website link first.");
    setBusy(true);
    try {
      const result = await run({ data: { vendorId, links } });
      if (!result.ok) toast.error(result.message);
      else toast.success(result.message);
      await stored.refetch();
    } catch (error) {
      toast.error(String((error as Error)?.message ?? error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-3 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <Link2 className="h-4 w-4 text-gold" /> Link check
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{checkVerdict(summary)}</p>
      {lastChecked && <p className="mt-1 text-[11px] text-muted-foreground">Last checked {niceDate(lastChecked)}.</p>}
      {summary.failing.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-xs text-destructive">
          {summary.failing.map((url) => (
            <li key={url} className="break-all">{url}</li>
          ))}
        </ul>
      )}
      <Button type="button" size="sm" variant="outline" className="mt-2" disabled={busy} onClick={check}>
        <ShieldQuestion className="h-4 w-4" /> {busy ? "Checking…" : "Check links now"}
      </Button>
    </div>
  );
}
