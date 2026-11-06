import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Review = { id: string; booking_id: string; vendor_id: string; client_id: string; reviewer_name: string | null; rating: number; comment: string | null; vendor_reply: string | null; created_at: string };

export function Stars({ value, onChange, size = "h-4 w-4" }: { value: number; onChange?: (n: number) => void; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Star className={`${size} ${n <= Math.round(value) ? "fill-gold text-gold" : "text-muted-foreground"}`} />;
        return onChange ? <button type="button" key={n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => onChange(n)}>{icon}</button> : <span key={n}>{icon}</span>;
      })}
    </span>
  );
}

export function useVendorReviews(vendorId: string) {
  return useQuery({
    queryKey: ["reviews", vendorId],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendor_reviews").select("*").eq("vendor_id", vendorId).order("created_at", { ascending: false });
      if (error) throw error;
      return data as Review[];
    },
  });
}

export function RatingSummary({ vendorId }: { vendorId: string }) {
  const { data } = useVendorReviews(vendorId);
  if (!data?.length) return <span className="text-sm text-muted-foreground">No reviews yet</span>;
  const avg = data.reduce((s, r) => s + r.rating, 0) / data.length;
  return <span className="inline-flex items-center gap-2 text-sm"><Stars value={avg} /><b>{avg.toFixed(1)}</b><span className="text-muted-foreground">({data.length} review{data.length > 1 ? "s" : ""})</span></span>;
}

export function ReviewsList({ vendorId, canReply = false }: { vendorId: string; canReply?: boolean }) {
  const { data } = useVendorReviews(vendorId);
  const qc = useQueryClient();
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  async function saveReply(id: string) {
    const { error } = await supabase.from("vendor_reviews").update({ vendor_reply: reply.trim() || null }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Reply saved");
    setReplying(null);
    qc.invalidateQueries({ queryKey: ["reviews", vendorId] });
  }
  if (!data) return <p className="text-sm text-muted-foreground">Loading reviews…</p>;
  if (!data.length) return <p className="text-sm text-muted-foreground">No reviews yet. Reviews come from couples after a completed booking.</p>;
  return (
    <div className="space-y-3">
      <RatingSummary vendorId={vendorId} />
      {data.map((r) => (
        <div key={r.id} className="rounded-xl border border-border bg-card p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><Stars value={r.rating} /><span className="text-xs text-muted-foreground">{r.reviewer_name || "A couple"} · {new Date(r.created_at).toLocaleDateString()}</span></div>
          {r.comment && <p className="mt-2">{r.comment}</p>}
          {r.vendor_reply && replying !== r.id && <p className="mt-2 rounded-lg bg-secondary p-2"><b>Vendor reply:</b> {r.vendor_reply}</p>}
          {canReply && (replying === r.id ? (
            <div className="mt-2 space-y-2"><Textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} /><div className="flex gap-2"><Button size="sm" onClick={() => saveReply(r.id)}>Save reply</Button><Button size="sm" variant="ghost" onClick={() => setReplying(null)}>Cancel</Button></div></div>
          ) : (
            <Button size="sm" variant="outline" className="mt-2" onClick={() => { setReplying(r.id); setReply(r.vendor_reply ?? ""); }}>{r.vendor_reply ? "Edit reply" : "Reply"}</Button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ReviewBooking({ bookingId, vendorId }: { bookingId: string; vendorId: string }) {
  const qc = useQueryClient();
  const { data: existing, isLoading } = useQuery({
    queryKey: ["my-review", bookingId],
    queryFn: async () => (await supabase.from("vendor_reviews").select("*").eq("booking_id", bookingId).maybeSingle()).data as Review | null,
  });
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  if (isLoading) return null;

  async function save() {
    if (rating < 1) return toast.error("Choose a star rating");
    const { data: u } = await supabase.auth.getUser();
    const res = existing
      ? await supabase.from("vendor_reviews").update({ rating, comment: comment.trim() || null }).eq("id", existing.id)
      : await supabase.from("vendor_reviews").insert({ booking_id: bookingId, vendor_id: vendorId, client_id: u.user!.id, rating, comment: comment.trim() || null });
    if (res.error) return toast.error(res.error.message);
    toast.success("Thanks for your review");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["my-review", bookingId] });
    qc.invalidateQueries({ queryKey: ["reviews", vendorId] });
  }

  if (!open) return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      {existing && <><span>Your review:</span><Stars value={existing.rating} /></>}
      <Button size="sm" variant={existing ? "ghost" : "default"} onClick={() => { setOpen(true); setRating(existing?.rating ?? 0); setComment(existing?.comment ?? ""); }}>{existing ? "Edit review" : "Rate this vendor"}</Button>
    </div>
  );
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-border p-3">
      <Stars value={rating} onChange={setRating} size="h-6 w-6" />
      <Textarea placeholder="How was your experience?" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
      <div className="flex gap-2"><Button size="sm" onClick={save}>Submit review</Button><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </div>
  );
}
