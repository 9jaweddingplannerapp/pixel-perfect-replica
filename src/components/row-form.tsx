import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectClass } from "./vendor-filters";

export type Field = { name: string; label: string; type?: "text" | "number" | "date" | "select"; options?: string[]; required?: boolean };

// Simple inline add form used by the plan sections.
export function RowForm({ fields, onSubmit, submitLabel = "Add" }: { fields: Field[]; onSubmit: (v: Record<string, string>) => Promise<boolean>; submitLabel?: string }) {
  const init = Object.fromEntries(fields.map((f) => [f.name, f.options?.[0] ?? ""]));
  const [v, setV] = useState<Record<string, string>>(init);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={async (e) => { e.preventDefault(); setBusy(true); const ok = await onSubmit(v); setBusy(false); if (ok) setV(init); }}
    >
      {fields.map((f) => (
        <div key={f.name}>
          <Label className="text-xs">{f.label}</Label>
          {f.type === "select" ? (
            <select className={selectClass} value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })}>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
          ) : (
            <Input type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} required={f.required} value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />
          )}
        </div>
      ))}
      <div className="flex items-end"><Button type="submit" className="w-full" disabled={busy}>{submitLabel}</Button></div>
    </form>
  );
}
