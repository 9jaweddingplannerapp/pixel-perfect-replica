import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BookingChat } from "@/components/booking-chat";
import { Button } from "@/components/ui/button";
import { BOOKING_STATUS_LABEL } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/$planId/messages")({
  head: () => ({ meta: [{ title: "Messages — 9Ja Wedding Planner" }, { name: "description", content: "Every conversation with your vendors in one inbox." }] }),
  component: MessagesHub,
});

type Conversation = {
  id: string;
  service: string;
  status: string;
  vendor: string;
};

type MessageRow = {
  id: string;
  booking_id: string;
  body: string;
  image_path: string | null;
  sender_id: string;
  read_at: string | null;
  created_at: string;
};

function MessagesHub() {
  const { planId } = Route.useParams();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);

  const bookings = useQuery({
    queryKey: ["inbox-bookings", planId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("id, service, status, vendors!bookings_vendor_id_fkey(business_name)")
        .eq("plan_id", planId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((b) => ({
        id: b.id,
        service: b.service,
        status: b.status,
        vendor: (b.vendors as unknown as { business_name: string } | null)?.business_name ?? "Vendor",
      })) as Conversation[];
    },
  });

  const ids = useMemo(() => (bookings.data ?? []).map((b) => b.id), [bookings.data]);

  const messages = useQuery({
    queryKey: ["inbox-messages", planId],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_messages")
        .select("id, booking_id, body, image_path, sender_id, read_at, created_at")
        .in("booking_id", ids)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as MessageRow[];
    },
  });

  useEffect(() => {
    if (selected === null && bookings.data?.length) setSelected(bookings.data[0].id);
  }, [bookings.data, selected]);

  const summaries = useMemo(() => {
    const map = new Map<string, { last?: MessageRow; unread: number; total: number }>();
    for (const b of bookings.data ?? []) map.set(b.id, { unread: 0, total: 0 });
    for (const m of messages.data ?? []) {
      const entry = map.get(m.booking_id);
      if (!entry) continue;
      entry.total += 1;
      if (!m.read_at) entry.unread += 1;
      if (!entry.last) entry.last = m;
    }
    return map;
  }, [bookings.data, messages.data]);

  const conversations = bookings.data ?? [];
  const empty = bookings.isLoading === false && conversations.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Vendors & bookings</p>
          <h2 className="font-display text-2xl font-semibold">Messages</h2>
          <p className="text-sm text-muted-foreground">Every conversation with your vendors, in one place.</p>
        </div>
        <Button asChild variant="outline" size="sm"><Link to="/plans/$planId/vendors" params={{ planId }}><Search className="h-4 w-4" /> Find more vendors</Link></Button>
      </div>

      {empty ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-gold" />
          <p className="mt-2 font-display text-xl">No conversations yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Chat opens as soon as you request a booking. Find a vendor you like and send your first request.
          </p>
          <Button asChild className="mt-4"><Link to="/plans/$planId/vendors" params={{ planId }}>Browse vendors</Link></Button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {conversations.map((c) => {
              const s = summaries.get(c.id);
              const active = selected === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelected(c.id);
                    void qc.invalidateQueries({ queryKey: ["inbox-messages", planId] });
                  }}
                  className={`block w-full px-4 py-3 text-left hover:bg-accent ${active ? "bg-accent" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-medium">{c.vendor}</p>
                    {!!s?.unread && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-gold-foreground">{s.unread}</span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{c.service} · {BOOKING_STATUS_LABEL[c.status] ?? c.status}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {s?.last ? (s.last.image_path && !s.last.body ? "📷 Photo" : s.last.body) : "No messages yet"}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
            {selected ? (
              <>
                <p className="font-display text-lg">{conversations.find((c) => c.id === selected)?.vendor}</p>
                <p className="text-xs text-muted-foreground">Private to this booking. Photos use 1-hour signed links.</p>
                <BookingChat key={selected} bookingId={selected} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Pick a conversation to start reading.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
