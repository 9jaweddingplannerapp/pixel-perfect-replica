import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "./vendor-filters";
import { NG_STATES } from "@/lib/ng";

export type PlanInput = {
  couple_names: string; hashtag: string; wedding_type: string; wedding_date: string; city: string; state: string;
  venue: string; guest_count: string; total_budget: string; currency: string; amount_paid: string;
  cultural_requirements: string; priorities: string; notes: string;
};

export const emptyPlan: PlanInput = { couple_names: "", hashtag: "", wedding_type: "Both", wedding_date: "", city: "", state: "Lagos", venue: "", guest_count: "", total_budget: "", currency: "NGN", amount_paid: "0", cultural_requirements: "", priorities: "", notes: "" };

export function toRow(f: PlanInput) {
  return {
    couple_names: f.couple_names.trim(), hashtag: f.hashtag.trim() || null, wedding_type: f.wedding_type,
    wedding_date: f.wedding_date || null, city: f.city || null, state: f.state || null, venue: f.venue || null,
    guest_count: f.guest_count ? Number(f.guest_count) : null, total_budget: Number(f.total_budget || 0),
    currency: f.currency, amount_paid: Number(f.amount_paid || 0),
    cultural_requirements: f.cultural_requirements || null, priorities: f.priorities || null, notes: f.notes || null,
  };
}

export function PlanForm({ initial, onSubmit, submitLabel }: { initial: PlanInput; onSubmit: (f: PlanInput) => Promise<void>; submitLabel: string }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof PlanInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await onSubmit(f); } finally { setBusy(false); } }} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Label>Couple names</Label><Input value={f.couple_names} onChange={set("couple_names")} placeholder="Tolu & Chidi" required /></div>
      <div><Label>Wedding hashtag</Label><Input value={f.hashtag} onChange={set("hashtag")} placeholder="#TC2026" /></div>
      <div><Label>Wedding type</Label><select className={selectClass} value={f.wedding_type} onChange={set("wedding_type")}><option>Traditional</option><option>White</option><option>Both</option></select></div>
      <div><Label>Wedding date</Label><Input type="date" value={f.wedding_date} onChange={set("wedding_date")} /></div>
      <div><Label>Expected guests</Label><Input type="number" min={0} value={f.guest_count} onChange={set("guest_count")} /></div>
      <div><Label>City</Label><Input value={f.city} onChange={set("city")} /></div>
      <div><Label>State</Label><select className={selectClass} value={f.state} onChange={set("state")}>{NG_STATES.map((s) => <option key={s}>{s}</option>)}</select></div>
      <div className="sm:col-span-2"><Label>Venue or event location</Label><Input value={f.venue} onChange={set("venue")} /></div>
      <div><Label>Total budget</Label><Input type="number" min={0} value={f.total_budget} onChange={set("total_budget")} required /></div>
      <div><Label>Currency</Label><select className={selectClass} value={f.currency} onChange={set("currency")}><option>NGN</option><option>USD</option><option>GBP</option><option>EUR</option></select></div>
      <div><Label>Amount already paid</Label><Input type="number" min={0} value={f.amount_paid} onChange={set("amount_paid")} /></div>
      <div className="sm:col-span-2"><Label>Cultural requirements</Label><Textarea value={f.cultural_requirements} onChange={set("cultural_requirements")} placeholder="e.g. Yoruba engagement + Igbo wine carrying" /></div>
      <div className="sm:col-span-2"><Label>Planning priorities</Label><Textarea value={f.priorities} onChange={set("priorities")} placeholder="e.g. food, photography, aso ebi" /></div>
      <div className="sm:col-span-2"><Label>Additional notes</Label><Textarea value={f.notes} onChange={set("notes")} /></div>
      <Button type="submit" className="sm:col-span-2" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button>
    </form>
  );
}
