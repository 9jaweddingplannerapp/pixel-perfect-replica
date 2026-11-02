import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { usePlanRows } from "@/hooks/use-plan";
import { RowForm } from "@/components/row-form";

export const Route = createFileRoute("/_authenticated/plans/$planId/team")({ component: Team });

function Team() {
  const { planId } = Route.useParams();
  const rows = usePlanRows("team_members", planId, "name");
  return (
    <div className="space-y-5">
      <RowForm
        fields={[
          { name: "name", label: "Name", required: true },
          { name: "role", label: "Role (e.g. Chief bridesmaid)" },
          { name: "contact", label: "Contact" },
          { name: "responsibilities", label: "Responsibilities" },
        ]}
        submitLabel="Add member"
        onSubmit={(v) => rows.add({ name: v.name, role: v.role || null, contact: v.contact || null, responsibilities: v.responsibilities || null })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.data?.map((m) => (
          <div key={m.id} className="flex items-start justify-between rounded-xl border border-border bg-card p-4">
            <div><p className="font-display text-xl">{m.name}</p><p className="text-sm text-gold">{m.role}</p><p className="text-sm text-muted-foreground">{m.contact}</p><p className="mt-1 text-sm">{m.responsibilities}</p></div>
            <button aria-label="Delete" onClick={() => rows.remove(m.id)}><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
