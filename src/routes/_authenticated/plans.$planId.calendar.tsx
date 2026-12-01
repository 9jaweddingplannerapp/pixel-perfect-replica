import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BOOKING_STATUS_LABEL } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/$planId/calendar")({
  head: () => ({ meta: [{ title: "Calendar — 9Ja Wedding Planner" }, { name: "description", content: "Vendor meetings, tastings and fittings for this wedding." }] }),
  component: CalendarPage,
});

type AppointmentRow = {
  id: string;
  booking_id: string;
  starts_at: string;
  location: string | null;
  type: string;
  status: string;
  notes: string | null;
  bookings: { service: string; status: string; vendors: { business_name: string } | null } | null;
};

const STATUS_STYLE: Record<string, string> = {
  scheduled: "bg-accent text-accent-foreground",
  rescheduled: "bg-gold/20 text-foreground",
  completed: "bg-secondary text-muted-foreground",
  cancelled: "bg-destructive/10 text-destructive line-through",
};

function CalendarPage() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const appointments = useQuery({
    queryKey: ["plan-appointments", planId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select("id, booking_id, starts_at, location, type, status, notes, bookings(service, status, vendors!bookings_vendor_id_fkey(business_name))")
        .eq("plan_id", planId)
        .order("starts_at");
      if (error) throw error;
      return (data ?? []) as unknown as AppointmentRow[];
    },
  });

  async function setStatus(id: string, status: "completed" | "cancelled") {
    const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(status === "completed" ? "Marked as done" : "Appointment cancelled");
    qc.invalidateQueries({ queryKey: ["plan-appointments", planId] });
    qc.invalidateQueries({ queryKey: ["appointments"] });
  }

  const now = Date.now();
  const rows = appointments.data ?? [];
  const upcoming = rows.filter((a) => new Date(a.starts_at).getTime() >= now && a.status !== "cancelled");
  const past = rows.filter((a) => new Date(a.starts_at).getTime() < now || a.status === "cancelled");

  function group(list: AppointmentRow[]) {
    const groups = new Map<string, AppointmentRow[]>();
    for (const a of list) {
      const day = new Date(a.starts_at).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      groups.set(day, [...(groups.get(day) ?? []), a]);
    }
    return [...groups];
  }

  function Row({ a }: { a: AppointmentRow }) {
    const open = a.status === "scheduled" || a.status === "rescheduled";
    return (
      <li className="rounded-xl border border-border bg-card p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium">
              {new Date(a.starts_at).toLocaleTimeString([], { timeStyle: "short" })} · {a.type}
            </p>
            <p className="text-sm text-muted-foreground">
              {a.bookings?.vendors?.business_name ?? "Vendor"} · {a.bookings?.service}
            </p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {a.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{a.location}</span>}
              <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{a.bookings ? BOOKING_STATUS_LABEL[a.bookings.status] ?? a.bookings.status : ""}</span>
            </div>
            {a.notes && <p className="mt-1 text-xs text-muted-foreground">{a.notes}</p>}
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${STATUS_STYLE[a.status] ?? "bg-accent"}`}>{a.status}</span>
        </div>
        {open && (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setStatus(a.id, "completed")}>Mark done</Button>
            <Button size="sm" variant="ghost" onClick={() => confirm("Cancel this appointment?") && setStatus(a.id, "cancelled")}>Cancel</Button>
            <Button asChild size="sm" variant="ghost"><Link to="/plans/$planId/bookings" params={{ planId }}>Manage on booking</Link></Button>
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Vendors & bookings</p>
          <h2 className="font-display text-2xl font-semibold">Appointments & calendar</h2>
          <p className="text-sm text-muted-foreground">Tastings, fittings, site visits and meetings across every vendor.</p>
        </div>
        <Button asChild size="sm" variant="outline"><Link to="/plans/$planId/bookings" params={{ planId }}><CalendarDays className="h-4 w-4" /> Add from a booking</Link></Button>
      </div>

      {appointments.isLoading && <p className="text-muted-foreground">Loading appointments…</p>}

      {!appointments.isLoading && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <p className="font-display text-xl">No appointments yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Appointments live inside each booking. Open a booking and add a tasting, fitting or site visit — it appears here.
          </p>
          <Button asChild className="mt-4"><Link to="/plans/$planId/bookings" params={{ planId }}>Open bookings</Link></Button>
        </div>
      )}

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">Upcoming</p>
          {group(upcoming).map(([day, items]) => (
            <div key={day}>
              <p className="text-sm font-semibold">{day}</p>
              <ul className="mt-1.5 space-y-2">{items.map((a) => <Row key={a.id} a={a} />)}</ul>
            </div>
          ))}
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Past & cancelled</p>
          {group(past).map(([day, items]) => (
            <div key={day}>
              <p className="text-sm font-semibold text-muted-foreground">{day}</p>
              <ul className="mt-1.5 space-y-2 opacity-80">{items.map((a) => <Row key={a.id} a={a} />)}</ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
