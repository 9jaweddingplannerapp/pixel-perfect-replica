import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/admin/categories")({
  component: CategoryManager,
});

function CategoryManager() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [sort, setSort] = useState("30");
  const [busy, setBusy] = useState(false);

  const cats = useQuery({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("vendor_categories").select("*").order("sort");
      if (error) throw error;
      return data;
    },
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) return toast.error("Category names need at least two characters.");
    setBusy(true);
    const { error } = await supabase.from("vendor_categories").insert({ name: clean, sort: Number(sort) || 30, active: true });
    setBusy(false);
    if (error?.code === "23505") return toast.info("That category already exists.");
    if (error) return toast.error(error.message);
    setName("");
    toast.success("Category added");
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  }

  async function toggle(id: number, active: boolean) {
    const { error } = await supabase.from("vendor_categories").update({ active: !active }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(active ? "Category hidden from search" : "Category is live again");
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  }

  async function remove(id: number, label: string) {
    if (!confirm(`Delete "${label}"? Vendors already tagged with it keep the tag, but it disappears from search filters.`)) return;
    const { error } = await supabase.from("vendor_categories").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Category deleted");
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  }

  return (
    <AdminPage title="Categories & taxonomy" subtitle="The vendor categories couples filter by and vendors pick from. Hiding one removes it from search without touching existing vendors.">
      <form onSubmit={add} className="mb-5 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[1fr,7rem,auto] sm:items-end">
        <div><Label>New category</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alaga Ijoko" /></div>
        <div><Label>Sort order</Label><Input type="number" value={sort} onChange={(e) => setSort(e.target.value)} /></div>
        <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add category"}</Button>
      </form>

      {cats.isLoading && <p className="text-muted-foreground">Loading categories…</p>}
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        {!!cats.data?.length && (
          <table className="w-full min-w-[30rem] text-left text-sm">
            <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
              <tr><th className="px-3 py-2">Category</th><th className="px-3 py-2">Sort</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {cats.data.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-medium">{c.name}</td>
                  <td className="px-3 py-2 text-muted-foreground">{c.sort}</td>
                  <td className="px-3 py-2">{c.active ? "Live" : "Hidden"}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => toggle(c.id, c.active)}>{c.active ? "Hide" : "Show"}</Button>
                      <Button size="sm" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => remove(c.id, c.name)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Budget starter allocations (catering, venue, attire, photography, decor, entertainment, rites, emergency) are still
        generated in <code>src/lib/budget.ts</code> and are editable per plan. A configurable platform-wide weighting table is a
        follow-up.
      </p>
    </AdminPage>
  );
}
