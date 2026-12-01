import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarX, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { niceDate } from "@/lib/ng";

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Dates the vendor is unavailable, so couples searching that date do not see them. */
export function VendorBlackouts({ vendorId }: { vendorId: string }) {
  const qc = useQueryClient();
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["vendor-blackouts", vendorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendor_unavailability")
        .select("*")
        .eq("vendor_id", vendorId)
        .gte("date", today())
        .order("date");
      if (error) throw error;
      return data;
    },
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!date) return toast.error("Pick the date you are unavailable.");
    setBusy(true);
    const { error } = await supabase.from("vendor_unavailability").insert({ vendor_id: vendorId, date, reason: reason.trim() || null });
    setBusy(false);
    if (error?.code === "23505") return toast.info("That date is already blocked.");
    if (error) return toast.error(error.message);
    toast.success(`${niceDate(date)} is now blocked`);
    setDate("");
    setReason("");
    qc.invalidateQueries({ queryKey: ["vendor-blackouts", vendorId] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("vendor_unavailability").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Date opened again");
    qc.invalidateQueries({ queryKey: ["vendor-blackouts", vendorId] });
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <CalendarX className="h-4 w-4 text-gold" />
        <p className="font-semibold">Blackout dates</p>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Block days you are already booked for outside the platform. Vendors with a blocked date are hidden from that date's
        search, so couples do not send requests you cannot take.
      </p>
      <form onSubmit={add} className="mt-3 grid gap-2 sm:grid-cols-[10rem,1fr,auto] sm:items-end">
        <div><Label>Date</Label><Input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} required /></div>
        <div><Label>Note (private)</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Off-platform wedding in Ibadan" /></div>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Block date"}</Button>
      </form>
      {isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {data?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No blackout dates. You are open on every date.</p>}
      {!!data?.length && (
        <ul className="mt-3 space-y-1.5">
          {data.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span>
                <strong>{niceDate(d.date)}</strong>
                {d.reason && <span className="text-muted-foreground"> · {d.reason}</span>}
              </span>
              <Button size="sm" variant="ghost" aria-label={`Open ${niceDate(d.date)} again`} onClick={() => remove(d.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
