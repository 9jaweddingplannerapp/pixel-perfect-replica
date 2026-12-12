import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppointmentChat } from "./booking-chat";
import { sendLifecycleEmail } from "@/lib/lifecycle-email.functions";

export const APPT_TYPES = ["Consultation", "Site visit", "Tasting", "Fitting", "Rehearsal", "Trial session", "Payment meeting", "Other"];
const STATUS_LABEL: Record<string, string> = { scheduled: "Scheduled", rescheduled: "Rescheduled", cancelled: "Cancelled", completed: "Completed" };

type Appt = { id: string; starts_at: string; location: string | null; type: string; status: string; notes: string | null };

function toLocalInput(iso?: string) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 86400000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function ApptForm({ initial, onSave, onCancel }: { initial?: Appt; onSave: (v: { starts_at: string; location: string; type: string; notes: string }) => Promise<boolean>; onCancel: () => void }) {
  const [f, setF] = useState({ when: toLocalInput(initial?.starts_at), location: initial?.location ?? "", type: initial?.type ?? APPT_TYPES[0], notes: initial?.notes ?? "" });
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-2 grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await onSave({ starts_at: new Date(f.when).toISOString(), location: f.location, type: f.type, notes: f.notes });
        setBusy(false);
        if (ok) onCancel();
      }}
    >
      <div><Label>Date & time</Label><Input type="datetime-local" required value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} /></div>
      <div><Label>Type</Label>
        <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          {APPT_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2"><Label>Location</Label><Input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="e.g. Lekki showroom or Zoom" /></div>
      <div className="sm:col-span-2"><Label>Notes</Label><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      <div className="flex gap-2 sm:col-span-2">
        <Button size="sm" type="submit" disabled={busy}>{busy ? "Saving…" : initial ? "Save new time" : "Add appointment"}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>Close</Button>
      </div>
    </form>
  );
}

export function AppointmentsPanel({ bookingId, audience = "client" }: { bookingId: string; audience?: "client" | "vendor" }) {
  const qc = useQueryClient();
  const alertParticipants = useServerFn(sendLifecycleEmail);
  const key = ["appointments", bookingId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("appointments").select("*").eq("booking_id", bookingId).order("starts_at");
      if (error) throw error;
      return data as Appt[];
    },
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    const ch = supabase
      .channel(`appts-${bookingId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `booking_id=eq.${bookingId}` }, () => qc.invalidateQueries({ queryKey: ["appointments"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [bookingId, qc]);

  async function create(v: { starts_at: string; location: string; type: string; notes: string }) {
    const { data: created, error } = await supabase.from("appointments").insert({ booking_id: bookingId, ...v }).select("id").single();
    if (error) { toast.error(`Appointment not saved: ${error.message}`); return false; }
    // A scheduled appointment is worth an email: the other side may not be watching the calendar.
    if (created?.id) {
      void alertParticipants({
        data: {
          bookingId,
          kind: "appointment",
          appointmentId: created.id,
          dedupeKey: `appt-new-${created.id}`,
          detail: `${v.type} · ${new Date(v.starts_at).toLocaleString()}${v.location ? ` · ${v.location}` : ""}`,
        },
      }).catch(() => {});
    }
    toast.success("Appointment saved");
    qc.invalidateQueries({ queryKey: ["appointments"] });
    return true;
  }
  async function update(id: string, patch: Partial<Appt>) {
    const { error } = await supabase.from("appointments").update(patch).eq("id", id);
    if (error) { toast.error(`Not updated: ${error.message}`); return false; }
    toast.success("Appointment updated");
    qc.invalidateQueries({ queryKey: ["appointments"] });
    return true;
  }

  return (
    <div className="mt-3 rounded-xl bg-secondary/40 p-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">Appointments</p>
        {!adding && <Button size="sm" variant="outline" onClick={() => setAdding(true)}>+ New</Button>}
      </div>
      {data?.length === 0 && !adding && <p className="text-xs text-muted-foreground">No appointments yet.</p>}
      <ul className="mt-2 space-y-2">
        {data?.map((a) => {
          const open = a.status === "scheduled" || a.status === "rescheduled";
          return (
            <li key={a.id} className="rounded-lg border border-border bg-card p-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-medium">{a.type} · {new Date(a.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>
                <span className="rounded-full bg-accent px-2 text-xs">{STATUS_LABEL[a.status]}</span>
              </div>
              {a.location && <p className="text-muted-foreground">{a.location}</p>}
              {a.notes && <p className="text-muted-foreground">{a.notes}</p>}
              <AppointmentChat audience={audience} bookingId={bookingId} startsAt={a.starts_at} location={a.location} />
              {open && editing !== a.id && (
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditing(a.id)}>Reschedule</Button>
                  <Button size="sm" variant="outline" onClick={() => update(a.id, { status: "completed" })}>Mark done</Button>
                  <Button size="sm" variant="ghost" onClick={() => confirm("Cancel this appointment?") && update(a.id, { status: "cancelled" })}>Cancel</Button>
                </div>
              )}
              {editing === a.id && <ApptForm initial={a} onSave={(v) => update(a.id, v)} onCancel={() => setEditing(null)} />}
            </li>
          );
        })}
      </ul>
      {adding && <ApptForm onSave={create} onCancel={() => setAdding(false)} />}
    </div>
  );
}

export function AppointmentsToggle({ bookingId, audience = "client" }: { bookingId: string; audience?: "client" | "vendor" }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button size="sm" variant="ghost" className="mt-2" onClick={() => setOpen(!open)}>{open ? "Hide appointments" : "Appointments"}</Button>
      {open && <AppointmentsPanel bookingId={bookingId} audience={audience} />}
    </div>
  );
}

export function VendorCalendar({ vendorId }: { vendorId: string }) {
  const { data } = useQuery({
    queryKey: ["appointments", "vendor", vendorId],
    queryFn: async () => {
      const since = new Date(Date.now() - 86400000).toISOString();
      const { data, error } = await supabase.from("appointments").select("*, bookings(couple_names, service)").eq("vendor_id", vendorId).gte("starts_at", since).neq("status", "cancelled").order("starts_at");
      if (error) throw error;
      return data;
    },
  });
  if (!data) return <p className="text-muted-foreground">Loading…</p>;
  if (data.length === 0) return <p className="text-muted-foreground">No upcoming appointments. Add one from a booking.</p>;
  const groups = new Map<string, typeof data>();
  for (const a of data) {
    const d = new Date(a.starts_at).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    groups.set(d, [...(groups.get(d) ?? []), a]);
  }
  return (
    <div className="space-y-4">
      {[...groups].map(([day, items]) => (
        <div key={day}>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">{day}</p>
          <ul className="mt-1 space-y-2">
            {items.map((a) => (
              <li key={a.id} className="flex gap-3 rounded-xl border border-border bg-card p-3 text-sm">
                <span className="w-16 shrink-0 font-semibold">{new Date(a.starts_at).toLocaleTimeString([], { timeStyle: "short" })}</span>
                <div>
                  <span>{a.type} with {a.bookings?.couple_names ?? "client"} · {a.bookings?.service}{a.location ? ` · ${a.location}` : ""}{a.status === "completed" ? " · done" : ""}</span>
                  <div><AppointmentChat audience="vendor" bookingId={a.booking_id} startsAt={a.starts_at} location={a.location} /></div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
