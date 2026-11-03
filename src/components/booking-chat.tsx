import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function MsgImage({ path }: { path: string }) {
  const { data } = useQuery({
    queryKey: ["msg-img", path],
    staleTime: 50 * 60 * 1000,
    queryFn: async () => (await supabase.storage.from("message-images").createSignedUrl(path, 3600)).data?.signedUrl ?? null,
  });
  if (!data) return <div className="h-32 w-40 animate-pulse rounded-lg bg-muted" />;
  return <a href={data} target="_blank" rel="noreferrer"><img src={data} alt="Attachment" className="max-h-56 rounded-lg" /></a>;
}

// Private conversation between the couple and the vendor on one booking.
export function BookingChat({ bookingId }: { bookingId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["booking-messages", bookingId];
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const { data: msgs } = useQuery({
    queryKey: key,
    queryFn: async () => (await supabase.from("booking_messages").select("*").eq("booking_id", bookingId).order("created_at")).data ?? [],
  });

  useEffect(() => {
    const ch = supabase
      .channel(`bm-${bookingId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "booking_messages", filter: `booking_id=eq.${bookingId}` }, () =>
        qc.invalidateQueries({ queryKey: ["booking-messages", bookingId] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [bookingId, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
    const unread = msgs?.filter((m) => m.sender_id !== user?.id && !m.read_at).map((m) => m.id) ?? [];
    if (unread.length) supabase.from("booking_messages").update({ read_at: new Date().toISOString() }).in("id", unread).then(() => {});
  }, [msgs, user?.id]);

  async function send(image?: File) {
    if (!text.trim() && !image) return;
    setBusy(true);
    let image_path: string | null = null;
    if (image) {
      if (!image.type.startsWith("image/")) { setBusy(false); return toast.error("Only images can be attached"); }
      if (image.size > 5 * 1024 * 1024) { setBusy(false); return toast.error("Image must be under 5MB"); }
      image_path = `${bookingId}/${crypto.randomUUID()}-${image.name.replace(/[^\w.-]/g, "_")}`;
      const up = await supabase.storage.from("message-images").upload(image_path, image);
      if (up.error) { setBusy(false); return toast.error(up.error.message); }
    }
    const { error } = await supabase.from("booking_messages").insert({ booking_id: bookingId, body: text.trim(), image_path });
    setBusy(false);
    if (error) return toast.error(error.message);
    setText("");
    qc.invalidateQueries({ queryKey: key });
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-background">
      <div className="max-h-80 space-y-2 overflow-y-auto p-3">
        {msgs?.length === 0 && <p className="text-sm text-muted-foreground">No messages yet. Say hello!</p>}
        {msgs?.map((m) => {
          const mine = m.sender_id === user?.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                {m.image_path && <MsgImage path={m.image_path} />}
                {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                <p className="mt-1 text-[10px] opacity-70">{new Date(m.created_at).toLocaleString()}{mine && m.read_at ? " · Seen" : ""}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form className="flex gap-2 border-t border-border p-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) send(f); }} />
        <Button type="button" size="icon" variant="outline" aria-label="Attach image" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" /></Button>
        <Input value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" />
        <Button type="submit" size="icon" aria-label="Send" disabled={busy || !text.trim()}><Send className="h-4 w-4" /></Button>
      </form>
    </div>
  );
}

export function ChatToggle({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button size="sm" variant="ghost" className="mt-2 px-0 text-primary" onClick={() => setOpen(!open)}>{open ? "Hide messages" : "Messages"}</Button>
      {open && <BookingChat bookingId={bookingId} />}
    </div>
  );
}
