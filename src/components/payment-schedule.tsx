import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/vendor-filters";
import { money, niceDate } from "@/lib/ng";
import {
  MILESTONE_KINDS,
  milestoneState,
  scheduleTotals,
  type MilestoneKind,
  type PaymentMilestone,
} from "@/lib/payment-schedule";

const TONE: Record<string, string> = {
  Paid: "bg-accent text-accent-foreground",
  "Part-paid": "bg-secondary text-secondary-foreground",
  Overdue: "bg-destructive/10 text-destructive",
  Due: "bg-muted text-muted-foreground",
};

function MilestoneRow({ row, currency, editable }: { row: PaymentMilestone; currency: string; editable: boolean }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    amount: String(row.amount ?? 0),
    paid: String(row.paid ?? 0),
    due: row.due_date ?? "",
  });
  const [busy, setBusy] = useState(false);
  const state = milestoneState(row);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["booking-payments"] });
    qc.invalidateQueries({ queryKey: ["bookings"], exact: false });
    qc.invalidateQueries({ queryKey: ["vendor-bookings"], exact: false });
  }

  async function save() {
    const amount = Number(form.amount || 0);
    const paid = Number(form.paid || 0);
    if (!Number.isFinite(amount) || amount < 0) return toast.error("Amount must be zero or more.");
    if (!Number.isFinite(paid) || paid < 0) return toast.error("Received must be zero or more.");
    if (paid > amount) return toast.error("Received cannot exceed the milestone amount.");
    setBusy(true);
    const { error } = await supabase
      .from("booking_payments")
      .update({ amount, paid, due_date: form.due || null })
      .eq("id", row.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${row.label} updated`);
    refresh();
  }

  async function remove() {
    setBusy(true);
    const { error } = await supabase.from("booking_payments").delete().eq("id", row.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${row.label} removed`);
    refresh();
  }

  if (!editable) {
    return (
      <tr className="border-t border-border">
        <td className="px-3 py-2">{row.label}</td>
        <td className="px-3 py-2 text-muted-foreground">{niceDate(row.due_date)}</td>
        <td className="px-3 py-2">{money(Number(row.amount ?? 0), currency)}</td>
        <td className="px-3 py-2">{money(Number(row.paid ?? 0), currency)}</td>
        <td className="px-3 py-2">{money(Math.max(0, Number(row.amount) - Number(row.paid)), currency)}</td>
        <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${TONE[state]}`}>{state}</span></td>
      </tr>
    );
  }

  return (
    <tr className="border-t border-border align-top">
      <td className="px-3 py-2">
        <p className="font-medium">{row.label}</p>
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{row.kind}</p>
      </td>
      <td className="px-3 py-2">
        <Label className="sr-only">Due date for {row.label}</Label>
        <Input className="h-8 w-36" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
      </td>
      <td className="px-3 py-2">
        <Label className="sr-only">Amount due for {row.label}</Label>
        <Input className="h-8 w-28" type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
      </td>
      <td className="px-3 py-2">
        <Label className="sr-only">Received for {row.label}</Label>
        <Input className="h-8 w-28" type="number" min={0} value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} />
      </td>
      <td className="px-3 py-2">{money(Math.max(0, Number(form.amount || 0) - Number(form.paid || 0)), currency)}</td>
      <td className="px-3 py-2">
        <span className={`rounded-full px-2 py-0.5 text-xs ${TONE[state]}`}>{state}</span>
        <div className="mt-1 flex gap-1">
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={save} disabled={busy}>Save</Button>
          <button aria-label={`Delete ${row.label}`} onClick={remove} disabled={busy} className="p-1">
            <Trash2 className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
      </td>
    </tr>
  );
}

/**
 * Deposit → milestones → balance for one booking. When a schedule exists the database owns
 * `bookings.agreed_fee` / `amount_received`, so this is the only place to record money.
 */
export function PaymentSchedule({
  bookingId,
  currency = "NGN",
  editable = false,
  title = "Payment schedule",
}: {
  bookingId: string;
  currency?: string;
  editable?: boolean;
  agreedFee?: number | null;
  weddingDate?: string | null;
  title?: string;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState({ label: "", kind: "milestone" as MilestoneKind, amount: "", due: "" });
  const [busy, setBusy] = useState(false);

  const rows = useQuery({
    queryKey: ["booking-payments", bookingId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_payments")
        .select("*")
        .eq("booking_id", bookingId)
        .order("sort")
        .order("due_date");
      if (error) throw error;
      return (data ?? []) as PaymentMilestone[];
    },
  });

  const list = rows.data ?? [];
  const totals = scheduleTotals(list);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["booking-payments", bookingId] });
    qc.invalidateQueries({ queryKey: ["bookings"], exact: false });
    qc.invalidateQueries({ queryKey: ["vendor-bookings"], exact: false });
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(draft.amount || 0);
    if (!draft.label.trim()) return toast.error("Name the milestone (e.g. Deposit, Final balance).");
    if (!Number.isFinite(amount) || amount < 0) return toast.error("Amount must be zero or more.");
    setBusy(true);
    const { error } = await supabase.from("booking_payments").insert({
      booking_id: bookingId,
      label: draft.label.trim(),
      kind: draft.kind,
      amount,
      due_date: draft.due || null,
      sort: list.length + 1,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setDraft({ label: "", kind: "milestone", amount: "", due: "" });
    toast.success("Milestone added");
    refresh();
  }

  async function seed() {
    setBusy(true);
    // The database seeds from the agreed fee so the split and due dates cannot drift from
    // `seedSchedule` in src/lib/payment-schedule.ts.
    const { error } = await supabase.rpc("seed_booking_milestones", { _booking: bookingId });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("50% deposit, 30% progress and 20% completion balance added — adjust them as agreed.");
    refresh();
  }

  return (
    <section className="mt-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-lg">{title}</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-secondary px-2 py-0.5">Scheduled {money(totals.scheduled, currency)}</span>
          <span className="rounded-full bg-accent px-2 py-0.5">Received {money(totals.received, currency)}</span>
          <span className="rounded-full bg-gold/20 px-2 py-0.5 font-semibold">Outstanding {money(totals.outstanding, currency)}</span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="mt-2 space-y-2 text-sm text-muted-foreground">
          <p>
            No milestones yet. Split the agreed fee so both sides know what is due and when: 50% procurement deposit,
            30% progress payment two weeks before, 20% completion balance on the wedding day.
          </p>
          {editable && (
            <Button size="sm" variant="outline" onClick={seed} disabled={busy}>
              <Plus className="h-4 w-4" /> Add 50 / 30 / 20 milestones
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left">
              <tr>
                {["Milestone", "Due", "Amount", "Received", "Balance", "Status"].map((h) => (
                  <th key={h} className="px-3 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((row) => (
                <MilestoneRow key={row.id} row={row} currency={currency} editable={editable} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editable && (
        <form onSubmit={add} className="mt-3 grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto] sm:items-end">
          <div>
            <Label className="text-xs">New milestone</Label>
            <Input className="h-8" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="e.g. Balance before wedding" />
          </div>
          <div>
            <Label className="text-xs">Type</Label>
            <select className={selectClass} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as MilestoneKind })}>
              {MILESTONE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs">Amount</Label>
            <Input className="h-8" type="number" min={0} value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Due</Label>
            <Input className="h-8" type="date" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value })} />
          </div>
          <Button size="sm" type="submit" disabled={busy}>Add</Button>
        </form>
      )}

      <p className="mt-2 text-xs text-muted-foreground">
        {list.length > 0
          ? "The agreed fee and amount received on this booking follow these milestones automatically. Money moves between the couple and the vendor directly — the platform records the schedule and never holds the funds."
          : "Recording a milestone sets this booking's agreed fee and amount received."}
      </p>
    </section>
  );
}
