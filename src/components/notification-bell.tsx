import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

// className lets the bell match whatever surface it sits on (public header, emerald workspace header).
export function NotificationBell({ className }: { className?: string } = {}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const key = ["notifications", user?.id];
  const { data = [] } = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });
  const unread = data.filter((n) => !n.read_at).length;

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`notif-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, () => qc.invalidateQueries({ queryKey: ["notifications"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, qc]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!user) return null;

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  return (
    <div className="relative" ref={box}>
      <button
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className={`relative grid h-9 w-9 place-items-center rounded-full ${className ?? "hover:bg-accent"}`}
        onClick={() => setOpen(!open)}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-4 py-2">
            <p className="font-semibold">Notifications</p>
            {unread > 0 && <button className="text-xs text-primary underline" onClick={() => markRead(data.filter((n) => !n.read_at).map((n) => n.id))}>Mark all as read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {data.length === 0 && <li className="p-4 text-sm text-muted-foreground">You're all caught up.</li>}
            {data.map((n) => (
              <li key={n.id}>
                <button
                  className={`block w-full border-b border-border/50 px-4 py-3 text-left text-sm hover:bg-accent ${n.read_at ? "opacity-70" : "bg-secondary/40"}`}
                  onClick={() => { if (!n.read_at) markRead([n.id]); setOpen(false); if (n.link) navigate({ to: n.link }); }}
                >
                  <p className="font-medium">{!n.read_at && <span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />}{n.title}</p>
                  {n.body && <p className="line-clamp-2 text-muted-foreground">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
