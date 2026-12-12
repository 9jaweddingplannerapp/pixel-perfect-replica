import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkableLinks, reachableStatus, type LinkCheck } from "@/lib/social-check";

/**
 * Server-side check of a vendor's saved links (`0036`, `record_vendor_link_checks()`).
 *
 * The format check on the profile proves nothing about a business; this asks each link's host
 * for an answer and keeps the last result for the owner and the admin desk. The fetch runs
 * here, never in the browser, so the page cannot be used to probe arbitrary hosts on the
 * user's network, and each request is short and bounded.
 *
 * A profile with more failures than successes is not blocked — the desk shows the warning and
 * the vendor can fix or remove the link.
 */

const TIMEOUT_MS = 6000;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

async function probe(url: string): Promise<LinkCheck> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // A HEAD first is cheap; some hosts refuse it, so a GET without a body is the fallback.
    let response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "9ja-wedding-planner-link-check/1.0" },
    }).catch(() => null);
    if (!response || response.status === 405 || response.status === 501) {
      response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: { "user-agent": "9ja-wedding-planner-link-check/1.0" },
      }).catch(() => null);
    }
    if (!response) return { url, reachable: false, status: null };
    return { url, reachable: reachableStatus(response.status), status: response.status };
  } finally {
    clearTimeout(timer);
  }
}

export type LinkCheckResult = {
  ok: boolean;
  checked: LinkCheck[];
  saved: number;
  message: string;
};

export const checkVendorLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { vendorId: string; links: string[] }) => {
    if (!data?.vendorId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.vendorId)) {
      throw new Error("Invalid vendor");
    }
    const links = checkableLinks(data.links ?? []);
    if (links.length === 0) throw new Error("Add at least one social or website link first.");
    return { vendorId: data.vendorId, links: links.slice(0, 6) };
  })
  .handler(async ({ data, context }): Promise<LinkCheckResult> => {
    const { supabase } = context;

    // RLS only returns the caller's own vendor row (or an admin's view), so this is also the
    // permission check; the database function repeats it.
    const { data: vendor, error } = await supabase
      .from("vendors")
      .select("id, social_links")
      .eq("id", data.vendorId)
      .maybeSingle();
    if (error) return { ok: false, checked: [], saved: 0, message: error.message };
    if (!vendor) return { ok: false, checked: [], saved: 0, message: "That vendor profile was not found." };

    const checks: LinkCheck[] = [];
    for (const link of data.links) {
      checks.push(await probe(link));
    }

    const { data: saved, error: saveError } = await supabase.rpc("record_vendor_link_checks", {
      _vendor: vendor.id,
      _results: checks,
    });
    if (saveError) return { ok: false, checked: checks, saved: 0, message: saveError.message };

    const failing = checks.filter((c) => !c.reachable);
    return {
      ok: true,
      checked: checks,
      saved: Number(saved ?? 0),
      message:
        failing.length === 0
          ? `All ${checks.length} links answered.`
          : `${failing.map((c) => hostOf(c.url)).join(", ")} did not answer. Fix or remove ${failing.length === 1 ? "it" : "them"}.`,
    };
  });
