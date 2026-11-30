import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { usePlan, usePlanRows } from "@/hooks/use-plan";
import { RowForm } from "@/components/row-form";
import { selectClass } from "@/components/vendor-filters";
import { money } from "@/lib/ng";

export const Route = createFileRoute("/_authenticated/plans/$planId/aso-ebi")({
  head: () => ({ meta: [{ title: "Aso Ebi tracker — 9Ja Wedding Planner" }, { name: "description", content: "Track aso ebi packages, payments and distribution." }] }),
  component: AsoEbi,
});

const GROUPS = ["Bride's family", "Groom's family", "Bridesmaids & groomsmen", "Friends", "Other"];
const STATUSES = ["Pending", "Delivered", "Picked up"];

function AsoEbi() {
  const { planId } = Route.useParams();
  const { data: plan } = usePlan(planId);
  const rows = usePlanRows("aso_ebi_packages", planId);
  const items = rows.data ?? [];
  const currency = plan?.currency ?? "NGN";

  const packages = items.reduce((s, i) => s + i.quantity, 0);
  const billed = items.reduce((s, i) => s + Number(i.price), 0);
  const collected = items.reduce((s, i) => s + Number(i.amount_paid), 0);
  const distributed = items.filter((i) => i.distribution_status !== "Pending").reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Planning suite</p>
        <h2 className="font-display text-2xl font-semibold">Aso Ebi & fabric tracker</h2>
        <p className="text-sm text-muted-foreground">Packages per family, what has been paid, and who has collected their fabric.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Packages", `${packages}`],
          ["Billed", money(billed, currency)],
          ["Collected", money(collected, currency)],
          ["Outstanding", money(Math.max(0, billed - collected), currency)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-display text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        {distributed} of {packages} packages delivered or picked up. Payments are what you entered and are not independently verified.
      </p>

      <RowForm
        fields={[
          { name: "name", label: "Package / person", required: true },
          { name: "family_group", label: "Family group", type: "select", options: GROUPS },
          { name: "fabric", label: "Fabric / style" },
          { name: "price", label: "Price per package", type: "number" },
          { name: "quantity", label: "Quantity (packages)", type: "number" },
          { name: "amount_paid", label: "Amount paid", type: "number" },
          { name: "notes", label: "Notes" },
        ]}
        submitLabel="Add aso ebi package"
        onSubmit={(v) =>
          rows.add({
            name: v.name,
            family_group: v.family_group,
            fabric: v.fabric || null,
            price: Number(v.price || 0),
            quantity: Number(v.quantity || 1),
            amount_paid: Number(v.amount_paid || 0),
            notes: v.notes || null,
          })
        }
      />

      {items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <p className="font-display text-xl">No aso ebi packages yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add one row per family group or package (fabric type, price, quantity, amount collected) and track collection status.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left">
              <tr>{["Package", "Group", "Fabric", "Price", "Qty", "Paid", "Balance", "Status", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
            </thead>
            <tbody>
              {items.map((i) => {
                const total = Number(i.price) * i.quantity;
                return (
                  <tr key={i.id} className="border-t border-border">
                    <td className="px-3 py-2">{i.name}{i.notes && <div className="text-xs text-muted-foreground">{i.notes}</div>}</td>
                    <td className="px-3 py-2">{i.family_group}</td>
                    <td className="px-3 py-2">{i.fabric ?? "—"}</td>
                    <td className="px-3 py-2">{money(i.price, currency)}</td>
                    <td className="px-3 py-2">{i.quantity}</td>
                    <td className="px-3 py-2">{money(i.amount_paid, currency)}</td>
                    <td className="px-3 py-2">{money(Math.max(0, total - Number(i.amount_paid)), currency)}</td>
                    <td className="px-3 py-2">
                      <select
                        className={selectClass}
                        value={i.distribution_status}
                        onChange={(e) => rows.update(i.id, { distribution_status: e.target.value })}
                        aria-label={`Distribution status for ${i.name}`}
                      >
                        {STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2"><button aria-label="Delete package" onClick={() => rows.remove(i.id)}><Trash2 className="h-4 w-4 text-muted-foreground" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
