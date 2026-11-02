import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { usePlanRows } from "@/hooks/use-plan";
import { RowForm } from "@/components/row-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/$planId/checklist")({ component: Checklist });

function Checklist() {
  const { planId } = Route.useParams();
  const rows = usePlanRows("tasks", planId, "due_date");
  const total = rows.data?.length ?? 0;
  const done = rows.data?.filter((t) => t.done).length ?? 0;
  return (
    <div className="space-y-5">
      <div><div className="flex justify-between text-sm"><span>Progress & timeline</span><span>{done}/{total} done</span></div><Progress className="mt-2" value={total ? (done / total) * 100 : 0} /></div>
      <RowForm
        fields={[
          { name: "name", label: "Task", required: true },
          { name: "due_date", label: "Due date", type: "date" },
          { name: "priority", label: "Priority", type: "select", options: ["Medium", "High", "Low"] },
          { name: "description", label: "Notes / related vendor" },
        ]}
        submitLabel="Add task"
        onSubmit={(v) => rows.add({ name: v.name, due_date: v.due_date || null, priority: v.priority, description: v.description || null })}
      />
      <ul className="space-y-2">
        {rows.data?.map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <Checkbox checked={t.done} onCheckedChange={(c) => rows.update(t.id, { done: !!c })} />
            <div className="flex-1">
              <p className={t.done ? "text-muted-foreground line-through" : "font-medium"}>{t.name}</p>
              <p className="text-xs text-muted-foreground">{niceDate(t.due_date)} · {t.priority}{t.description ? ` · ${t.description}` : ""}</p>
            </div>
            <button aria-label="Delete" onClick={() => rows.remove(t.id)}><Trash2 className="h-4 w-4 text-muted-foreground" /></button>
          </li>
        ))}
        {total === 0 && <p className="text-sm text-muted-foreground">No tasks yet. Add your own, or ask the AI planner for a checklist.</p>}
      </ul>
    </div>
  );
}
