import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PORTFOLIO_FILES_PER_VENDOR, PORTFOLIO_TOTAL_FREE, fileQuota, portfolioTotalQuota } from "@/lib/storage-limits";

export const MIN_PORTFOLIO_IMAGES = 3;

type Post = { id: string; caption: string; category: string | null; images: string[]; created_at: string };

async function signAll(paths: string[]) {
  if (!paths.length) return {} as Record<string, string>;
  const { data } = await supabase.storage.from("portfolio").createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string])) as Record<string, string>;
}

function usePortfolio(vendorId: string) {
  return useQuery({
    queryKey: ["portfolio", vendorId],
    queryFn: async () => {
      const { data, error } = await supabase.from("portfolio_posts").select("*").eq("vendor_id", vendorId).order("created_at", { ascending: false });
      if (error) throw error;
      const urls = await signAll(data.flatMap((p) => p.images));
      return { posts: data as Post[], urls };
    },
  });
}

function Lightbox({ images, start, onClose }: { images: string[]; start: number; onClose: () => void }) {
  const [i, setI] = useState(start);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/90 p-4" onClick={onClose} role="dialog" aria-label="Image viewer">
      <button aria-label="Close" className="absolute right-4 top-4 text-background" onClick={onClose}><X /></button>
      <img src={images[i]} alt="" className="max-h-[85vh] max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
      {images.length > 1 && (
        <>
          <button aria-label="Previous" className="absolute left-3 text-background" onClick={(e) => { e.stopPropagation(); setI((i - 1 + images.length) % images.length); }}><ChevronLeft className="h-8 w-8" /></button>
          <button aria-label="Next" className="absolute right-3 text-background" onClick={(e) => { e.stopPropagation(); setI((i + 1) % images.length); }}><ChevronRight className="h-8 w-8" /></button>
        </>
      )}
    </div>
  );
}

// `maxImages` is the paid-tier limit for one post (10 free, 20 Vendor Pro); the database
// trigger `portfolio_images_limit` enforces the same number.
export function PortfolioGallery({ vendorId, editable = false, categories = [], maxImages = 10 }: { vendorId: string; editable?: boolean; categories?: string[]; maxImages?: number }) {
  const { data } = usePortfolio(vendorId);
  const [view, setView] = useState<{ images: string[]; i: number } | null>(null);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [caption, setCaption] = useState("");

  if (!data) return <p className="text-sm text-muted-foreground">Loading portfolio…</p>;
  const total = data.posts.reduce((n, p) => n + p.images.length, 0);

  async function remove(p: Post) {
    if (!confirm("Delete this post?")) return;
    const { error } = await supabase.from("portfolio_posts").delete().eq("id", p.id);
    if (error) return toast.error(error.message);
    await supabase.storage.from("portfolio").remove(p.images);
    toast.success("Post deleted");
    qc.invalidateQueries({ queryKey: ["portfolio", vendorId] });
  }
  async function saveCaption(id: string) {
    const { error } = await supabase.from("portfolio_posts").update({ caption }).eq("id", id);
    if (error) return toast.error(error.message);
    setEditing(null);
    toast.success("Caption saved");
    qc.invalidateQueries({ queryKey: ["portfolio", vendorId] });
  }

  return (
    <div>
      {editable && <NewPost vendorId={vendorId} categories={categories} maxImages={maxImages} currentTotal={total} />}
      {editable && total < MIN_PORTFOLIO_IMAGES && (
        <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-sm">Add at least {MIN_PORTFOLIO_IMAGES} images to complete your portfolio ({total}/{MIN_PORTFOLIO_IMAGES}).</p>
      )}
      {data.posts.length === 0 && !editable && <p className="text-muted-foreground">No portfolio posts yet.</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {data.posts.map((p) => {
          const imgs = p.images.map((x) => data.urls[x]).filter((u): u is string => !!u);
          return (
            <article key={p.id} className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className={`grid gap-0.5 ${imgs.length > 1 ? "grid-cols-2" : ""}`}>
                {imgs.slice(0, 4).map((u, i) => (
                  <button key={u} className="relative aspect-square overflow-hidden" onClick={() => setView({ images: imgs, i })}>
                    <img src={u} alt={p.caption || "Portfolio image"} loading="lazy" className="h-full w-full object-cover transition hover:scale-105" />
                    {i === 3 && imgs.length > 4 && <span className="absolute inset-0 grid place-items-center bg-foreground/50 text-lg font-semibold text-background">+{imgs.length - 4}</span>}
                  </button>
                ))}
              </div>
              <div className="p-3 text-sm">
                {p.category && <span className="rounded-full bg-accent px-2 py-0.5 text-xs">{p.category}</span>}
                {editing === p.id ? (
                  <div className="mt-2 flex gap-2"><Input value={caption} onChange={(e) => setCaption(e.target.value)} /><Button size="sm" onClick={() => saveCaption(p.id)}>Save</Button></div>
                ) : (
                  p.caption && <p className="mt-2">{p.caption}</p>
                )}
                {editable && editing !== p.id && (
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setEditing(p.id); setCaption(p.caption); }}>Edit caption</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(p)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {view && <Lightbox images={view.images} start={view.i} onClose={() => setView(null)} />}
    </div>
  );
}

function NewPost({ vendorId, categories, maxImages, currentTotal }: { vendorId: string; categories: string[]; maxImages: number; currentTotal: number }) {
  const pro = maxImages > 10;
  const qc = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!files.length) return toast.error("Choose at least one image");
    if (files.length > maxImages) return toast.error(`Up to ${maxImages} images per post`);
    if (files.length + currentTotal > PORTFOLIO_FILES_PER_VENDOR) {
      return toast.error(`A portfolio holds at most ${PORTFOLIO_FILES_PER_VENDOR} files. Delete an old post first.`);
    }
    const totalRoom = portfolioTotalQuota(currentTotal, files.length, pro);
    if (!totalRoom.ok) return toast.error(totalRoom.reason);
    const bad = files.find((f) => !f.type.startsWith("image/") || !fileQuota(f.size, 5 * 1024 * 1024, f.name).ok);
    if (bad) return toast.error(`${bad.name}: images only, up to 5 MB`);
    setBusy(true);
    const paths: string[] = [];
    for (const f of files) {
      const path = `${vendorId}/${crypto.randomUUID()}.${f.name.split(".").pop() || "jpg"}`;
      const { error } = await supabase.storage.from("portfolio").upload(path, f, { contentType: f.type });
      if (error) { setBusy(false); if (paths.length) await supabase.storage.from("portfolio").remove(paths); return toast.error(`Upload failed: ${error.message}`); }
      paths.push(path);
    }
    const { error } = await supabase.from("portfolio_posts").insert({ vendor_id: vendorId, caption, category: category || null, images: paths });
    setBusy(false);
    if (error) { await supabase.storage.from("portfolio").remove(paths); return toast.error(`Post not saved: ${error.message}`); }
    toast.success("Post added");
    setFiles([]); setCaption("");
    (e.target as HTMLFormElement).reset();
    qc.invalidateQueries({ queryKey: ["portfolio", vendorId] });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
      <p className="font-semibold sm:col-span-2">New portfolio post</p>
      <div className="sm:col-span-2">
        <Label>Images (up to {maxImages} per post, 5 MB each)</Label>
        <Input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        <p className="mt-1 text-xs text-muted-foreground">
          {pro
            ? `${currentTotal} files in your portfolio. Vendor Pro has no total limit.`
            : `${currentTotal} of ${PORTFOLIO_TOTAL_FREE} free portfolio images used. Vendor Pro removes the total limit.`}
        </p>
      </div>
      <div><Label>Caption</Label><Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="e.g. Yoruba traditional décor, Ikeja" /></div>
      <div><Label>Service category</Label>
        <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">—</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <Button type="submit" disabled={busy} className="sm:col-span-2">{busy ? "Uploading…" : `Post ${files.length ? `${files.length} image(s)` : ""}`}</Button>
    </form>
  );
}

type Service = { id: string; category: string; name: string; price: string | null; description: string | null };

export function ServicesList({ vendorId, editable = false, categories = [] }: { vendorId: string; editable?: boolean; categories?: string[] }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["services", vendorId],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendor_services").select("*").eq("vendor_id", vendorId).order("category").order("created_at");
      if (error) throw error;
      return data as Service[];
    },
  });
  const [f, setF] = useState({ category: categories[0] ?? "", name: "", price: "", description: "" });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!f.category || !f.name.trim()) return toast.error("Category and service name are required");
    const { error } = await supabase.from("vendor_services").insert({ vendor_id: vendorId, category: f.category, name: f.name.trim(), price: f.price || null, description: f.description || null });
    if (error) return toast.error(error.message);
    toast.success("Service added");
    setF({ ...f, name: "", price: "", description: "" });
    qc.invalidateQueries({ queryKey: ["services", vendorId] });
  }
  async function del(id: string) {
    const { error } = await supabase.from("vendor_services").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["services", vendorId] });
  }

  const groups = new Map<string, Service[]>();
  for (const s of data ?? []) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);

  return (
    <div className="space-y-4">
      {editable && (
        <form onSubmit={add} className="grid gap-2 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
          <p className="font-semibold sm:col-span-2">Add a service</p>
          <div><Label>Category</Label>
            <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
              <option value="">Choose…</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div><Label>Service name</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Full-day coverage" /></div>
          <div><Label>Price</Label><Input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="e.g. From ₦250,000" /></div>
          <div><Label>Description</Label><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <Button type="submit" className="sm:col-span-2">Add service</Button>
        </form>
      )}
      {data?.length === 0 && <p className="text-sm text-muted-foreground">No services listed yet.</p>}
      {[...groups].map(([cat, items]) => (
        <div key={cat}>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">{cat}</p>
          <ul className="mt-1 divide-y divide-border rounded-xl border border-border bg-card">
            {items.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div><p className="font-medium">{s.name}</p>{s.description && <p className="text-muted-foreground">{s.description}</p>}</div>
                <div className="flex shrink-0 items-center gap-2">
                  {s.price && <span className="font-semibold">{s.price}</span>}
                  {editable && <button aria-label="Delete service" onClick={() => del(s.id)}><Trash2 className="h-4 w-4 text-muted-foreground" /></button>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
