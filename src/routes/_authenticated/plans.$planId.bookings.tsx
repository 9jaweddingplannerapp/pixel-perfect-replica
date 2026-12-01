import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ChatToggle } from "@/components/booking-chat";
import { ReviewBooking } from "@/components/vendor-reviews";
import { AppointmentsToggle } from "@/components/appointments";
import { PaymentSchedule } from "@/components/payment-schedule";
import { BOOKING_STATUS_LABEL } from "@/lib/ng";
import { clientNextStatuses, type BookingStatus } from "@/lib/booking-rules";

export const Route = createFileRoute("/_authenticated/plans/$planId/bookings")({ component: Bookings });

const LABEL: Partial<Record<BookingStatus, string>> = { CANCELLED: "Cancel request", PENDING_VENDOR_CONFIRMATION: "Accept new time & resubmit" };

function Bookings() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["bookings", planId],
    queryFn: async () => (await supabase.from("bookings").select("*, vendors!bookings_vendor_id_fkey(business_name)").eq("plan_id", planId).order("created_at", { ascending: false })).data ?? [],
  });
  async function setStatus(id: string, status: BookingStatus) {
    const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["bookings", planId] });
    toast.success("Booking updated");
  }
  return (
    <div className="space-y-3">
      {data?.length === 0 && <p className="text-muted-foreground">No booking requests yet. Find a vendor and tap “Request booking”.</p>}
      {data?.map((b) => (
        <div key={b.id} className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-xl">{b.vendors?.business_name} · {b.service}</p>
            <span className="rounded-full bg-accent px-2 py-0.5 text-xs">{BOOKING_STATUS_LABEL[b.status]}</span>
          </div>
          <p className="text-sm text-muted-foreground">{b.requested_at ? new Date(b.requested_at).toLocaleString() : ""} · {b.service_method} · {b.location}</p>
          {b.vendor_note && <p className="mt-1 text-sm">Vendor note: {b.vendor_note}</p>}
          <div className="mt-3 flex gap-2">
            {clientNextStatuses(b.status as BookingStatus).map((s) => (
              <Button key={s} size="sm" variant={s === "CANCELLED" ? "outline" : "default"} onClick={() => setStatus(b.id, s)}>{LABEL[s]}</Button>
            ))}
          </div>
          <PaymentSchedule bookingId={b.id} title="Payment schedule" />
          {b.status === "COMPLETED" && <ReviewBooking bookingId={b.id} vendorId={b.vendor_id} />}
          <ChatToggle bookingId={b.id} />
          <AppointmentsToggle bookingId={b.id} />
        </div>
      ))}
    </div>
  );
}
