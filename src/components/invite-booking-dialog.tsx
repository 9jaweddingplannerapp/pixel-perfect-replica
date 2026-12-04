import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { selectClass } from "./vendor-filters";
import { SERVICE_METHODS, money } from "@/lib/ng";
import { readConversionResult } from "@/lib/external-invites";

export type ConvertibleInvite = {
  id: string;
  vendor_name: string;
  category: string;
  budget_allocated: number | null;
  wedding_date: string | null;
};

/**
 * Accepts a vendor who claimed an external request: creates the booking (client_id stays
 * the account that sent the RFP) and mirrors the agreed amount into the plan budget.
 */
export function ConvertInviteDialog({
  invite,
  planId,
  currency,
  planDate,
}: {
  invite: ConvertibleInvite;
  planId: string;
  currency: string;
  planDate: string | null;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    service: invite.category,
    when: planDate ? `${planDate}T10:00` : "",
    amount: invite.budget_allocated != null ? String(invite.budget_allocated) : "",
    method: "EVENT/VENUE SERVICE",
    notes: "",
  });
  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("convert_external_invite_to_booking", {
      _invite: invite.id,
      _service: form.service,
      _service_method: form.method,
      ...(form.amount !== "" ? { _agreed_amount: Number(form.amount) } : {}),
      ...(form.when ? { _requested_at: new Date(form.when).toISOString() } : {}),
      ...(form.notes ? { _notes: form.notes } : {}),
    });
    setBusy(false);
    if (error) return toast.error(error.message);

    const result = readConversionResult(data);
    if (!result.ok) return toast.error(result.error ?? "Could not create the booking.");

    for (const key of ["external-invites", "bookings", "budget_items", "plan"]) {
      qc.invalidateQueries({ queryKey: [key, planId] });
    }
    if (result.alreadyConverted) {
      toast.info("This vendor is already booked on the plan.");
    } else {
      toast.success(`${invite.vendor_name} booked · ${money(result.agreedAmount ?? 0, currency)} added to the budget`);
    }
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-7 px-2 text-xs">Accept &amp; book</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Book {invite.vendor_name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label>Service</Label>
            <Input value={form.service} onChange={set("service")} required />
          </div>
          <div>
            <Label>Agreed amount ({currency})</Label>
            <Input type="number" min={0} step="0.01" value={form.amount} onChange={set("amount")} placeholder="0" />
          </div>
          <div>
            <Label>Date &amp; time</Label>
            <Input type="datetime-local" value={form.when} onChange={set("when")} />
          </div>
          <div>
            <Label>Service method</Label>
            <select className={selectClass} value={form.method} onChange={set("method")}>
              {SERVICE_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <Label>Notes for the vendor</Label>
            <Textarea value={form.notes} onChange={set("notes")} placeholder="e.g. load-in time, contact on the day" />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Booking…" : "Create booking & sync budget"}
          </Button>
          <p className="text-xs text-muted-foreground">
            The request is recorded against the couple&apos;s plan and the agreed amount is added to their expenses. The
            vendor profile may still be waiting for admin approval; the booking stands either way.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
