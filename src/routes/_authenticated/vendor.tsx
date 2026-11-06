import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ChatToggle } from "@/components/booking-chat";
import { PortfolioGallery, ServicesList } from "@/components/vendor-portfolio";
import { ReviewsList } from "@/components/vendor-reviews";
import { AppointmentsToggle, VendorCalendar } from "@/components/appointments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BOOKING_STATUS_LABEL, niceDate } from "@/lib/ng";
import { vendorNextStatuses, type BookingStatus } from "@/lib/booking-rules";

export const Route = createFileRoute("/_authenticated/vendor")({
  head: () => ({ meta: [{ title: "Vendor dashboard — 9Ja Wedding Planner" }, { name: "description", content: "Manage your vendor business." }, { property: "og:title", content: "Vendor dashboard" }, { property: "og:description", content: "Manage your vendor business." }] }),
  component: VendorDash,
});

const ACTION: Record<string, string> = { CONFIRMED: "Accept", DECLINED: "Decline", RESCHEDULE_REQUESTED: "Request reschedule", IN_PROGRESS: "Start", COMPLETED: "Mark completed", CANCELLED: "Cancel" };

function VendorDash() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const vendor = useQuery({
    queryKey: ["my-vendor", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("vendors").select("*").eq("user_id", user!.id).maybeSingle()).data,
  });
  const bookings = useQuery({
    queryKey: ["vendor-bookings", vendor.data?.id],
    enabled: !!vendor.data,
    queryFn: async () => (await supabase.from("bookings").select("*").eq("vendor_id", vendor.data!.id).order("created_at", { ascending: false })).data ?? [],
  });
  const [form, setForm] = useState({ business_name: "", description: "", city: "", state: "", service_areas: "", price_range: "", social: "" });
  useEffect(() => {
    const v = vendor.data;
    if (v) setForm({ business_name: v.business_name, description: v.description ?? "", city: v.city ?? "", state: v.state ?? "", service_areas: v.service_areas ?? "", price_range: v.price_range ?? "", social: v.social_links.join(", ") });
  }, [vendor.data]);

  if (vendor.isLoading) return <p className="p-8">Loading…</p>;
  const v = vendor.data;
  if (!v) return <div className="p-8">No vendor profile on this account. <Link to="/register/vendor" className="text-primary underline">Join as a vendor</Link></div>;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("vendors").update({
      business_name: form.business_name, description: form.description, city: form.city, state: form.state,
      service_areas: form.service_areas, price_range: form.price_range || null,
      social_links: form.social.split(/[\s,]+/).filter(Boolean),
    }).eq("id", v!.id);
    if (error) return toast.error(error.message);
    toast.success("Profile saved");
    qc.invalidateQueries({ queryKey: ["my-vendor"] });
  }

  async function act(id: string, status: BookingStatus) {
    const note = status === "DECLINED" || status === "RESCHEDULE_REQUESTED" ? prompt("Add a note for the client (optional)") : null;
    const { error } = await supabase.from("bookings").update({ status, ...(note ? { vendor_note: note } : {}) }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Booking updated");
    qc.invalidateQueries({ queryKey: ["vendor-bookings"] });
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const pending = bookings.data?.filter((b) => b.status === "PENDING_VENDOR_CONFIRMATION").length ?? 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Vendor dashboard</p>
      <h1 className="text-4xl font-semibold">{v.business_name}</h1>
      <div className={`mt-3 rounded-xl px-4 py-3 text-sm ${v.status === "approved" ? "bg-accent" : "bg-secondary"}`}>
        {v.status === "approved" && "Your profile is approved and visible to couples."}
        {v.status === "pending" && "Your application is pending review. It will appear in search once approved."}
        {v.status === "declined" && `Your application was declined${v.decline_reason ? `: ${v.decline_reason}` : "."}`}
      </div>
      <Tabs defaultValue="bookings" className="mt-6">
        <TabsList className="h-auto flex-wrap"><TabsTrigger value="bookings">New clients & bookings {pending > 0 && `(${pending})`}</TabsTrigger><TabsTrigger value="calendar">Calendar</TabsTrigger><TabsTrigger value="services">Services</TabsTrigger><TabsTrigger value="portfolio">Portfolio</TabsTrigger><TabsTrigger value="reviews">Reviews</TabsTrigger><TabsTrigger value="profile">Profile</TabsTrigger></TabsList>
        <TabsContent value="bookings" className="space-y-3 pt-4">
          {bookings.data?.length === 0 && <p className="text-muted-foreground">No booking requests yet.</p>}
          {bookings.data?.map((b) => (
            <div key={b.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap justify-between gap-2"><p className="font-display text-xl">{b.couple_names} · {b.service}</p><span className="rounded-full bg-accent px-2 py-0.5 text-xs">{BOOKING_STATUS_LABEL[b.status]}</span></div>
              <p className="text-sm text-muted-foreground">Wedding {niceDate(b.wedding_date)} · Requested {b.requested_at ? new Date(b.requested_at).toLocaleString() : "—"} · {b.service_method} · {b.location} {b.guest_count ? `· ${b.guest_count} guests` : ""}</p>
              {b.details && <p className="mt-1 text-sm">{b.details}</p>}
              {b.notes && <p className="text-sm text-muted-foreground">{b.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {vendorNextStatuses(b.status as BookingStatus).map((s) => <Button key={s} size="sm" variant={s === "CONFIRMED" ? "default" : "outline"} onClick={() => act(b.id, s)}>{ACTION[s]}</Button>)}
              </div>
              <ChatToggle bookingId={b.id} />
          <AppointmentsToggle bookingId={b.id} />
            </div>
          ))}
        </TabsContent>
        <TabsContent value="calendar" className="pt-4"><VendorCalendar vendorId={v.id} /></TabsContent>
        <TabsContent value="services" className="pt-4"><ServicesList vendorId={v.id} editable categories={v.categories} /></TabsContent>
        <TabsContent value="portfolio" className="pt-4"><PortfolioGallery vendorId={v.id} editable categories={v.categories} /></TabsContent>
        <TabsContent value="reviews" className="pt-4"><ReviewsList vendorId={v.id} canReply /></TabsContent>
        <TabsContent value="profile" className="pt-4">
          <form onSubmit={saveProfile} className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Business name</Label><Input value={form.business_name} onChange={set("business_name")} /></div>
            <div><Label>City</Label><Input value={form.city} onChange={set("city")} /></div>
            <div><Label>State</Label><Input value={form.state} onChange={set("state")} /></div>
            <div className="sm:col-span-2"><Label>Service areas</Label><Input value={form.service_areas} onChange={set("service_areas")} /></div>
            <div className="sm:col-span-2"><Label>Prices / price range</Label><Input value={form.price_range} onChange={set("price_range")} placeholder="e.g. ₦150,000 – ₦400,000" /></div>
            <div className="sm:col-span-2"><Label>Description</Label><Textarea rows={5} value={form.description} onChange={set("description")} /></div>
            <div className="sm:col-span-2"><Label>Social links</Label><Input value={form.social} onChange={set("social")} /></div>
            <p className="text-xs text-muted-foreground sm:col-span-2">Categories: {v.categories.join(", ")}</p>
            <Button type="submit" className="sm:col-span-2">Save profile</Button>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
}
