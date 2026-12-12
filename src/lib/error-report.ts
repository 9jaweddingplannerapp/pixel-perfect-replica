/**
 * Error reporting: a crash the user saw goes to `error_reports` (migration `0036`) so an
 * administrator can see it at `/admin/emails`.
 *
 * The report carries no request bodies, no tokens and no message text — only the error
 * message, the route and a few labels. Reporting never throws: a failed report must not turn
 * one broken screen into two.
 */

import { supabase } from "@/integrations/supabase/client";

export type ErrorContext = Record<string, string | number | boolean | null | undefined>;

const SEEN = new Set<string>();

function clean(context: ErrorContext | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(context ?? {})) {
    if (value === undefined || value === null) continue;
    out[key.slice(0, 40)] = String(value).slice(0, 200);
  }
  return out;
}

/** Send one report. Repeat reports of the same error from this session are dropped. */
export async function reportClientError(error: unknown, boundary = "app", context?: ErrorContext): Promise<void> {
  try {
    const message = String((error as Error)?.message ?? error ?? "Unknown error").slice(0, 500);
    const signature = `${boundary}:${message}`;
    if (SEEN.has(signature)) return;
    SEEN.add(signature);

    const { data } = await supabase.auth.getUser();
    if (!data.user) return;

    await supabase.from("error_reports").insert({
      user_id: data.user.id,
      boundary,
      message,
      detail: String((error as Error)?.stack ?? "").slice(0, 4000) || null,
      url: typeof window === "undefined" ? null : window.location.href.slice(0, 500),
      user_agent: typeof navigator === "undefined" ? null : navigator.userAgent.slice(0, 300),
      context: clean(context),
    });
  } catch {
    // Reporting is best effort, always.
  }
}
