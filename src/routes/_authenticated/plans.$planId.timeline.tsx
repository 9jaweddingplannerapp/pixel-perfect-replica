import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Trash2, Wand2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { usePlan, usePlanRows } from "@/hooks/use-plan";
import { RowForm } from "@/components/row-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { CEREMONIES, formatStart, seedProgram, sortProgram } from "@/lib/wedding-program";
import { downloadCallSheet } from "@/lib/call-sheet";

export const Route = createFileRoute("/_authenticated/plans/$planId/timeline")({
  head: () => ({ meta: [{ title: "Day-of timeline — 9Ja Wedding Planner" }, { name: "description", content: "Build the traditional and white wedding programme." }] }),
  component: Timeline,
});

type TimelineBooking = {
  id: string;
  service: string;
  vendor_id: string;
  vendors: { business_name: string | null } | null;
};

function Timeline() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const { data: plan } = usePlan(planId);
  const rows = usePlanRows("plan_timeline", planId, "start_time");
  const bookings = useQuery({
    queryKey: ["plan-bookings", planId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("id, service, vendor_id, vendors!bookings_vendor_id_fkey(business_name)")
        .eq("plan_id", planId)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as TimelineBooking[];
    },
  });
  const bookingOptions = bookings.data ?? [];
  const [filter, setFilter] = useState<string>("All");
  const [busy, setBusy] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);

  const items = rows.data ?? [];
  const filtered = useMemo(
    () => sortProgram(filter === "All" ? items : items.filter((i) => i.ceremony === filter)),
    [items, filter],
  );
  const done = items.filter((i) => i.done).length;

  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const item of filtered) map.set(item.ceremony, [...(map.get(item.ceremony) ?? []), item]);
    return [...map];
  }, [filtered]);

  function tagBooking(id: string, bookingId: string) {
    const booking = bookingOptions.find((b) => b.id === bookingId);
    rows.update(id, booking ? { booking_id: booking.id, vendor_id: booking.vendor_id } : { booking_id: null, vendor_id: null });
  }

  const tagLabel = (bookingId: string | null) => {
    const booking = bookingOptions.find((b) => b.id === bookingId);
    return booking ? `${booking.vendors?.business_name ?? "Vendor"} · ${booking.service}` : "Whole day";
  };

  async function printSheet() {
    setSheetBusy(true);
    try {
      await downloadCallSheet(planId);
      toast.success("Call sheet downloaded — open it and print.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the call sheet.");
    } finally {
      setSheetBusy(false);
    }
  }

  async function seed() {
    if (!plan) return;
    setBusy(true);
    const starter = seedProgram(plan.wedding_type);
    const { error } = await supabase.from("plan_timeline").insert(
      starter.map((s, i) => ({ ...s, plan_id: planId, sort_order: i })) as never,
    );
    setBusy(false);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["plan_timeline", planId] });
    toast.success("Starter programme added — edit it to match your day.");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Planning suite</p>
          <h2 className="font-display text-2xl font-semibold">Day-of timeline & programme</h2>
          <p className="text-sm text-muted-foreground">Traditional rites and the white wedding programme, hour by hour.</p>
          <p className="mt-1 text-xs text-muted-foreground">The printable call sheet pulls every confirmed booking into one timeline with arrival times, contacts and service notes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={printSheet} disabled={sheetBusy}>
            <Printer className="h-4 w-4" /> {sheetBusy ? "Preparing…" : "Print call sheet"}
          </Button>
          <Button variant="outline" size="sm" onClick={seed} disabled={busy}>
            <Wand2 className="h-4 w-4" /> {busy ? "Adding…" : "Add starter programme"}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex justify-between text-sm"><span>{done}/{items.length} programme items confirmed</span><span>{items.length ? Math.round((done / items.length) * 100) : 0}%</span></div>
        <Progress className="mt-2" value={items.length ? (done / items.length) * 100 : 0} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {["All", ...CEREMONIES].map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className={`rounded-full border px-3 py-1 text-xs ${filter === c ? "border-gold bg-gold/15 font-semibold" : "border-border bg-card text-muted-foreground"}`}
          >
            {c}
          </button>
        ))}
      </div>

      <RowForm
        fields={[
          { name: "ceremony", label: "Ceremony", type: "select", options: [...CEREMONIES] },
          { name: "title", label: "Item (e.g. Bride's entrance)", required: true },
          { name: "start_time", label: "Start (e.g. 14:30)" },
          { name: "duration_minutes", label: "Minutes", type: "number" },
          { name: "owner", label: "Who is responsible" },
          { name: "notes", label: "Notes" },
        ]}
        submitLabel="Add to programme"
        onSubmit={(v) =>
          rows.add({
            ceremony: v.ceremony,
            title: v.title,
            start_time: v.start_time || null,
            duration_minutes: v.duration_minutes ? Number(v.duration_minutes) : null,
            owner: v.owner || null,
            notes: v.notes || null,
            sort_order: items.length,
          })
        }
      />

      {items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <p className="font-display text-xl">No programme yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add the starter programme for a {plan?.wedding_type?.toLowerCase() ?? "Nigerian"} wedding, then adjust times and
            owners. Dowry presentation, letter reading, church ceremony, reception and after-party are included.
          </p>
        </div>
      )}

      {groups.map(([ceremony, list]) => (
        <section key={ceremony}>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">{ceremony}</p>
          <ul className="mt-1.5 space-y-2">
            {list.map((item) => (
              <li key={item.id} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3">
                <Checkbox
                  className="mt-1"
                  checked={!!item.done}
                  onCheckedChange={(v) => rows.update(item.id, { done: !!v })}
                  aria-label={`Mark ${item.title} as confirmed`}
                />
                <div className="min-w-0 flex-1">
                  <p className={`font-medium ${item.done ? "text-muted-foreground line-through" : ""}`}>{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatStart(item.start_time, item.duration_minutes)}
                    {item.owner ? ` · ${item.owner}` : ""}
                  </p>
                  {item.notes && <p className="text-xs text-muted-foreground">{item.notes}</p>}
                  <div className="mt-1.5 flex items-center gap-2">
                    <label className="sr-only" htmlFor={`tag-${item.id}`}>Vendor for {item.title}</label>
                    <select
                      id={`tag-${item.id}`}
                      className="max-w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                      value={item.booking_id ?? ""}
                      onChange={(e) => tagBooking(item.id, e.target.value)}
                    >
                      <option value="">Whole day (no vendor)</option>
                      {bookingOptions.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.vendors?.business_name ?? "Vendor"} · {b.service}
                        </option>
                      ))}
                    </select>
                    {item.booking_id && (
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground">
                        {tagLabel(item.booking_id)}
                      </span>
                    )}
                  </div>
                </div>
                <button aria-label="Delete item" onClick={() => rows.remove(item.id)}>
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
