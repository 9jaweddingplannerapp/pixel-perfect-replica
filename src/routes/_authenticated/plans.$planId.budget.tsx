import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { usePlan, usePlanRows } from "@/hooks/use-plan";
import { RowForm } from "@/components/row-form";
import { money } from "@/lib/ng";
import { budgetAchieved, budgetTotals } from "@/lib/budget";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";

export const Route = createFileRoute("/_authenticated/plans/$planId/budget")({ component: Budget });

const CATS = ["Venue", "Catering", "Drinks", "Decor", "Photography & Video", "Attire & Aso Ebi", "Makeup & Hair", "Entertainment", "Cake", "Rentals", "Transportation", "Stationery", "Souvenirs", "Traditional items", "Other"];

function Budget() {
  const { planId } = Route.useParams();
  const { data: plan } = usePlan(planId);
  const rows = usePlanRows("budget_items", planId);
  const c = plan?.currency ?? "NGN";
  const items = rows.data ?? [];
  const t = budgetTotals(items, Number(plan?.total_budget ?? 0));
  const progress = budgetAchieved(items);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[["Total budget", t.budget], ["Estimated", t.estimated], ["Actual", t.actual], ["Paid (self-entered)", t.paid], ["Outstanding", t.outstanding], ["Remaining budget", t.remaining]].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="font-display text-2xl font-semibold">{money(v as number, c)}</p></div>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span>
            Achieved: <strong>{progress.achieved} / {progress.total}</strong> items ({progress.percent}%)
          </span>
          <span>
            {money(t.paid, c)} paid vs {money(t.outstanding, c)} remaining
          </span>
        </div>
        <Progress className="mt-2" value={progress.percent} />
      </div>

      <RowForm
        fields={[
          { name: "category", label: "Category", type: "select", options: CATS },
          { name: "description", label: "Description" },
          { name: "estimated", label: "Estimated", type: "number" },
          { name: "actual", label: "Actual", type: "number" },
          { name: "paid", label: "Paid", type: "number" },
          { name: "expense_date", label: "Date", type: "date" },
          { name: "notes", label: "Notes" },
        ]}
        submitLabel="Add expense"
        onSubmit={(v) => rows.add({ category: v.category, description: v.description || null, estimated: Number(v.estimated || 0), actual: Number(v.actual || 0), paid: Number(v.paid || 0), expense_date: v.expense_date || null, notes: v.notes || null })}
      />
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left"><tr>{["Achieved", "Category", "Description", "Estimated", "Actual", "Paid", "Balance", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {items.map((b) => (
              <tr key={b.id} className="border-t border-border">
                <td className="px-3 py-2">
                  <Checkbox
                    checked={!!b.achieved}
                    onCheckedChange={(value) => rows.update(b.id, { achieved: !!value })}
                    aria-label={`Mark ${b.category} as achieved`}
                  />
                </td>
                <td className={`px-3 py-2 ${b.achieved ? "text-muted-foreground" : ""}`}>{b.category}</td>
                <td className={`px-3 py-2 ${b.achieved ? "text-muted-foreground line-through" : ""}`}>{b.description}</td>
                <td className="px-3 py-2">{money(b.estimated, c)}</td><td className="px-3 py-2">{money(b.actual, c)}</td>
                <td className="px-3 py-2">{money(b.paid, c)}</td>
                <td className="px-3 py-2">{money(Math.max(0, Number(b.actual || b.estimated) - Number(b.paid)), c)}</td>
                <td className="px-3 py-2"><button aria-label="Delete" onClick={() => rows.remove(b.id)}><Trash2 className="h-4 w-4 text-muted-foreground" /></button></td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">No expenses yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Estimates are planning figures. Tick an item once it has been delivered or fully paid. Payments are what you entered and are not independently verified.</p>
    </div>
  );
}
