import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { naira } from "@/lib/admin";
import { BOOKING_STATUS_LABEL, niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/admin/bookings")({
  validateSearch: (search: Record<string, unknown>): { status?: string } => ({
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  component: BookingLedger,
});

const STATUSES = ["all", "PENDING_VENDOR_CONFIRMATION", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "DECLINED", "CANCELLED"] as const;

function BookingLedger() {
  const { status = "all" } = Route.useSearch();
  const navigate = useNavigate();

  const bookings = useQuery({
    queryKey: ["admin-bookings", status],
    queryFn: async () => {
      let query = supabase
        .from("bookings")
        .select("*, vendors!bookings_vendor_id_fkey(business_name), wedding_plans(couple_names, wedding_date, state)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (status !== "all") query = query.eq("status", status);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const agreed = bookings.data?.reduce((s, b) => s + Number(b.agreed_fee ?? 0), 0) ?? 0;
  const received = bookings.data?.reduce((s, b) => s + Number(b.amount_received ?? 0), 0) ?? 0;
  const completed = bookings.data?.filter((b) => b.status === "COMPLETED").length ?? 0;

  return (
    <AdminPage title="Transaction ledger" subtitle="Agreed fees, money received and outstanding balances across every booking on the platform.">
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Agreed fees</p><p className="font-display text-3xl font-semibold">{naira(agreed)}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Received</p><p className="font-display text-3xl font-semibold">{naira(received)}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Outstanding</p><p className="font-display text-3xl font-semibold">{naira(Math.max(0, agreed - received))}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Completed</p><p className="font-display text-3xl font-semibold">{completed}</p></div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Button key={s} size="sm" variant={status === s ? "default" : "outline"} onClick={() => navigate({ to: "/admin/bookings", search: { status: s === "all" ? undefined : s } })}>
            {s === "all" ? "All" : BOOKING_STATUS_LABEL[s] ?? s}
          </Button>
        ))}
      </div>

      {bookings.isLoading && <p className="text-muted-foreground">Loading bookings…</p>}
      {bookings.data?.length === 0 && <p className="text-muted-foreground">No bookings match this filter.</p>}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        {!!bookings.data?.length && (
          <table className="w-full min-w-[50rem] text-left text-sm">
            <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Couple</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Service</th>
                <th className="px-3 py-2">Wedding</th>
                <th className="px-3 py-2">Planner</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Agreed</th>
                <th className="px-3 py-2 text-right">Received</th>
                <th className="px-3 py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {bookings.data.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2">{b.wedding_plans?.couple_names ?? b.couple_names ?? "—"}</td>
                  <td className="px-3 py-2">{b.vendors?.business_name ?? "—"}</td>
                  <td className="px-3 py-2">{b.service}</td>
                  <td className="whitespace-nowrap px-3 py-2">{niceDate(b.wedding_date)}</td>
                  <td className="px-3 py-2 text-xs">{b.planner_name ?? "—"}</td>
                  <td className="px-3 py-2 text-xs">{BOOKING_STATUS_LABEL[b.status] ?? b.status}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{naira(Number(b.agreed_fee ?? 0))}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{naira(Number(b.amount_received ?? 0))}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{naira(Math.max(0, Number(b.agreed_fee ?? 0) - Number(b.amount_received ?? 0)))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminPage>
  );
}
