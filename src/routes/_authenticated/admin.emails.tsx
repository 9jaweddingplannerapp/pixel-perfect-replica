import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Mail, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/admin/emails")({
  head: () => ({ meta: [{ title: "Delivery & errors — 9Ja Wedding Planner" }, { name: "robots", content: "noindex" }] }),
  component: DeliveryDesk,
});

type Outbox = Database["public"]["Tables"]["email_outbox"]["Row"];
type ErrorRow = Database["public"]["Tables"]["error_reports"]["Row"];

const STATUSES = ["queued", "sent", "failed", "skipped"] as const;
type Status = (typeof STATUSES)[number];

function statusTone(status: string): string {
  if (status === "sent") return "bg-accent";
  if (status === "failed") return "bg-destructive/10 text-destructive";
  if (status === "queued") return "bg-gold/20";
  return "bg-secondary text-muted-foreground";
}

/**
 * What the platform actually emailed, and the crashes users hit. Support can answer "did they
 * get it?" from here without opening the database, and a `failed` row with its error is the
 * first thing to read when a vendor says no alert arrived.
 *
 * Read-only on purpose: this table is the record, so a desk cannot edit history.
 */
function DeliveryDesk() {
  const [status, setStatus] = useState<Status | "all">("all");

  const outbox = useQuery({
    queryKey: ["admin-outbox", status],
    queryFn: async () => {
      let query = supabase.from("email_outbox").select("*").order("created_at", { ascending: false }).limit(100);
      if (status !== "all") query = query.eq("status", status);
      const { data, error } = await query;
      if (error) throw error;
      return data as Outbox[];
    },
  });

  const counts = useQuery({
    queryKey: ["admin-outbox-counts"],
    queryFn: async () => {
      const rows = await Promise.all(
        STATUSES.map(async (s) => {
          const { count } = await supabase
            .from("email_outbox")
            .select("id", { count: "exact", head: true })
            .eq("status", s);
          return [s, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(rows) as Record<Status, number>;
    },
  });

  const errors = useQuery({
    queryKey: ["admin-error-reports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("error_reports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as ErrorRow[];
    },
  });

  return (
    <AdminPage
      title="Delivery & errors"
      subtitle="Every alert the platform tried to email, and every crash a signed-in person saw. Queued rows are filled by the hourly reminder sweep and delivered by /api/public/cron."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void outbox.refetch();
            void counts.refetch();
            void errors.refetch();
          }}
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      }
    >
      <section className="grid gap-3 sm:grid-cols-4">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatus(status === s ? "all" : s)}
            aria-pressed={status === s}
            className={`rounded-2xl border p-4 text-left ${status === s ? "border-primary bg-accent" : "border-border bg-card"}`}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{s}</p>
            <p className="mt-1 font-display text-2xl">{counts.data?.[s] ?? "—"}</p>
          </button>
        ))}
      </section>

      {status !== "all" && (
        <p className="mt-2 text-xs text-muted-foreground">
          Showing only <strong>{status}</strong> rows.{" "}
          <button className="underline" onClick={() => setStatus("all")}>
            Show all
          </button>
        </p>
      )}

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Mail className="h-4 w-4 text-gold" /> Email outbox
        </h2>
        <p className="text-xs text-muted-foreground">
          Newest 100. A missing <code>RESEND_API_KEY</code> records <strong>skipped</strong>, never sent — that is not a
          delivery failure.
        </p>
        {outbox.isLoading && <p className="mt-2 text-sm text-muted-foreground">Loading…</p>}
        {outbox.error && <p className="mt-2 text-sm text-destructive">{outbox.error.message}</p>}
        {outbox.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No email rows for this filter.</p>}
        {!!outbox.data?.length && (
          <ul className="mt-2 divide-y divide-border text-sm">
            {outbox.data.map((row) => (
              <li key={row.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{row.subject}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${statusTone(row.status)}`}>{row.status}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {row.to_email} · {row.kind} · {niceDate(row.created_at)}
                  {row.sent_at ? ` · sent ${niceDate(row.sent_at)}` : ""}
                </p>
                {row.error && <p className="mt-0.5 text-[11px] text-destructive">{row.error}</p>}
                {row.link && <p className="mt-0.5 break-all text-[11px] text-muted-foreground">{row.link}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 text-gold" /> Error reports
        </h2>
        <p className="text-xs text-muted-foreground">
          Reports from the app boundary, page crashes and unhandled promise rejections. The list holds no message text
          and no tokens.
        </p>
        {errors.isLoading && <p className="mt-2 text-sm text-muted-foreground">Loading…</p>}
        {errors.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No error has been reported.</p>}
        {!!errors.data?.length && (
          <ul className="mt-2 divide-y divide-border text-sm">
            {errors.data.map((row) => (
              <li key={row.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{row.message}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px]">{row.boundary}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {niceDate(row.created_at)}
                  {row.user_id ? ` · ${row.user_id.slice(0, 8)}…` : ""}
                  {row.url ? ` · ${row.url}` : ""}
                </p>
                {row.detail && <p className="mt-1 whitespace-pre-wrap break-words text-[11px] text-muted-foreground">{row.detail.slice(0, 600)}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-4 text-[11px] text-muted-foreground">
        Reminder emails carry no sender, so the cron flush can never pick up a live lifecycle send twice.
      </p>
    </AdminPage>
  );
}
