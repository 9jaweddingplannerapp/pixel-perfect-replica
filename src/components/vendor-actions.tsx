import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { selectClass } from "./vendor-filters";
import { SERVICE_METHODS } from "@/lib/ng";
import { useAuth } from "@/hooks/use-auth";
import { sendLifecycleEmail } from "@/lib/lifecycle-email.functions";

type V = { id: string; business_name: string; categories: string[] };

function usePlans() {
  return useQuery({
    queryKey: ["plans"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wedding_plans").select("id, couple_names, wedding_date, guest_count, venue").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function VendorActions({ vendor, planId }: { vendor: V; planId?: string }) {
  const plans = usePlans();
  const [pid, setPid] = useState(planId ?? "");
  const qc = useQueryClient();
  const chosen = pid || plans.data?.[0]?.id || "";

  if (plans.data && plans.data.length === 0) return <p className="text-sm text-muted-foreground">Create a wedding plan first to save or book vendors.</p>;

  async function save() {
    const { error } = await supabase.from("saved_vendors").insert({ plan_id: chosen, vendor_id: vendor.id });
    if (error?.code === "23505") return toast.info("Already saved to this plan");
    if (error) return toast.error(error.message);
    toast.success("Saved to your wedding plan");
    qc.invalidateQueries({ queryKey: ["saved", chosen] });
  }

  return (
    <div className="flex w-full flex-col gap-2">
      {!planId && (
        <select className={selectClass} value={chosen} onChange={(e) => setPid(e.target.value)} aria-label="Wedding plan">
          {plans.data?.map((p) => <option key={p.id} value={p.id}>{p.couple_names}</option>)}
        </select>
      )}
      <Button variant="outline" onClick={save} disabled={!chosen}>Save vendor</Button>
      {chosen && <BookingDialog vendor={vendor} planId={chosen} plan={plans.data?.find((p) => p.id === chosen)} />}
    </div>
  );
}

function BookingDialog({ vendor, planId, plan }: { vendor: V; planId: string; plan?: { couple_names: string; wedding_date: string | null; guest_count: number | null; venue: string | null } }) {
  const { user } = useAuth();
  const alertParticipants = useServerFn(sendLifecycleEmail);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ service: vendor.categories[0] ?? "", when: "", location: plan?.venue ?? "", method: "EVENT/VENUE SERVICE", guests: String(plan?.guest_count ?? ""), details: "", notes: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || busy) return;
    setBusy(true);
    const { data: created, error } = await supabase.from("bookings").insert({
      plan_id: planId, client_id: user.id, vendor_id: vendor.id,
      couple_names: plan?.couple_names, wedding_date: plan?.wedding_date,
      service: form.service, requested_at: form.when ? new Date(form.when).toISOString() : null,
      location: form.location, service_method: form.method,
      guest_count: form.guests ? Number(form.guests) : null, details: form.details, notes: form.notes,
    }).select("id").single();
    setBusy(false);
    if (error?.code === "23505") return toast.info("You already have a pending request for this service.");
    if (error) return toast.error(error.message);
    // The vendor may be offline; the in-app row already exists, this adds the email that reaches them.
    if (created?.id) {
      void alertParticipants({ data: { bookingId: created.id, kind: "booking", dedupeKey: `booking-new-${created.id}` } }).catch(() => {});
    }
    toast.success("Request sent. Waiting for the vendor to confirm.");
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button>Request booking</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Request {vendor.business_name}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div><Label>Service</Label>
            <select className={selectClass} value={form.service} onChange={set("service")}>{vendor.categories.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><Label>Requested date & time</Label><Input type="datetime-local" value={form.when} onChange={set("when")} required /></div>
          <div><Label>Service method</Label>
            <select className={selectClass} value={form.method} onChange={set("method")}>{SERVICE_METHODS.map((m) => <option key={m}>{m}</option>)}</select></div>
          <div><Label>Location</Label><Input value={form.location} onChange={set("location")} /></div>
          <div><Label>Guest count</Label><Input type="number" min={0} value={form.guests} onChange={set("guests")} /></div>
          <div><Label>Requirements</Label><Textarea value={form.details} onChange={set("details")} placeholder="e.g. menu, outfit details, coverage hours" /></div>
          <div><Label>Notes</Label><Textarea value={form.notes} onChange={set("notes")} /></div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send request"}</Button>
          <p className="text-xs text-muted-foreground">
            This is a request only. It is not confirmed until the vendor accepts. If this plan has an Event Planner, they are
            tagged on the booking and both they and the couple can follow the chat.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
