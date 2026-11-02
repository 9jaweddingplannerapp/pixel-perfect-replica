import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { usePlanRows } from "@/hooks/use-plan";
import { RowForm } from "@/components/row-form";
import { selectClass } from "@/components/vendor-filters";

export const Route = createFileRoute("/_authenticated/plans/$planId/guests")({ component: Guests });

const RSVP = ["Pending", "Attending", "Not attending", "Maybe"];
const INV = ["Not sent", "Sent", "Delivered"];

function Guests() {
  const { planId } = Route.useParams();
  const rows = usePlanRows("guests", planId, "name");
  const count = rows.data?.reduce((s, g) => s + g.party_size, 0) ?? 0;
  const attending = rows.data?.filter((g) => g.rsvp_status === "Attending").reduce((s, g) => s + g.party_size, 0) ?? 0;
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{count} people listed · {attending} attending</p>
      <RowForm
        fields={[
          { name: "name", label: "Guest name", required: true },
          { name: "contact", label: "Phone / email" },
          { name: "group_name", label: "Group (e.g. Bride's family)" },
          { name: "party_size", label: "Party size", type: "number" },
          { name: "notes", label: "Dietary / access notes" },
        ]}
        submitLabel="Add guest"
        onSubmit={(v) => rows.add({ name: v.name, contact: v.contact || null, group_name: v.group_name || null, party_size: Number(v.party_size || 1), notes: v.notes || null })}
      />
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left"><tr>{["Name", "Group", "Party", "Invitation", "RSVP", ""].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {rows.data?.map((g) => (
              <tr key={g.id} className="border-t border-border">
                <td className="px-3 py-2">{g.name}<div className="text-xs text-muted-foreground">{g.contact}</div></td>
                <td className="px-3 py-2">{g.group_name}</td><td className="px-3 py-2">{g.party_size}</td>
                <td className="px-3 py-2"><select className={selectClass} value={g.invitation_status} onChange={(e) => rows.update(g.id, { invitation_status: e.target.value })}>{INV.map((o) => <option key={o}>{o}</option>)}</select></td>
                <td className="px-3 py-2"><select className={selectClass} value={g.rsvp_status} onChange={(e) => rows.update(g.id, { rsvp_status: e.target.value })}>{RSVP.map((o) => <option key={o}>{o}</option>)}</select></td>
                <td className="px-3 py-2"><button aria-label="Delete" onClick={() => rows.remove(g.id)}><Trash2 className="h-4 w-4 text-muted-foreground" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
