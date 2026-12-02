import { supabase } from "@/integrations/supabase/client";
import { money, niceDate, BOOKING_STATUS_LABEL } from "./ng";
import { budgetTotals, paymentState } from "./budget";
import { milestoneState } from "./payment-schedule";
import { vendorPhone, VENDOR_CONTACT_SELECT } from "./vendor-contact";

function esc(s: unknown) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

const STYLE = `body{font-family:Georgia,serif;max-width:900px;margin:40px auto;padding:0 20px;color:#1d3b2f}
h1{color:#1d4d3a;margin-bottom:4px}h2{border-bottom:2px solid #c9a24a;padding-bottom:4px;margin-top:32px}
p.meta{color:#556;font-size:13px}table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}
th,td{border:1px solid #ddd;padding:6px;text-align:left}th{background:#f6efdf}
td.num{text-align:right;white-space:nowrap}.done{color:#1d7a4a;font-weight:bold}
.badge{display:inline-block;border:1px solid #c9a24a;border-radius:12px;padding:1px 8px;font-size:11px;color:#7a5d17}
footer{margin-top:40px;font-size:12px;color:#777}`;

const HEADING = (title: string, subtitle: string) =>
  `<h1>${esc(title)}</h1><p class="meta">${esc(subtitle)}</p>`;

function table(heads: string[], rows: unknown[][]) {
  if (!rows.length) return "<p><em>None recorded.</em></p>";
  return `<table><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows
    .map(
      (r) =>
        `<tr>${r
          .map((x, i) => {
            const numeric = typeof x === "number";
            return `<td${numeric && i > 0 ? ' class="num"' : ""}>${numeric ? esc(money(x)) : esc(x)}</td>`;
          })
          .join("")}</tr>`,
    )
    .join("")}</table>`;
}

function download(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function safeFilename(name: string, suffix: string) {
  return `${String(name).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}-${suffix}.html`;
}

function paymentNote() {
  return "Payments are as entered by the couple and vendor. They are not independently verified by 9Ja Wedding Planner.";
}

type VendorContact = {
  business_name?: string | null;
  phone?: string | null;
  vendor_contacts?: { phone?: string | null } | { phone?: string | null }[] | null;
  city?: string | null;
  state?: string | null;
  categories?: string[] | null;
};

type PlanSummary = {
  couple_names?: string | null;
  wedding_type?: string | null;
  wedding_date?: string | null;
  venue?: string | null;
  city?: string | null;
  state?: string | null;
};

type Booking = {
  id: string;
  vendor_id: string;
  service: string;
  status: string;
  requested_at: string | null;
  location: string | null;
  wedding_date: string | null;
  agreed_fee: number | null;
  amount_received: number;
  vendors?: VendorContact | null;
  wedding_plans?: PlanSummary | null;
};

// Builds the couple's printable package from saved records and downloads it.
export async function downloadPlanPackage(planId: string) {
  const [plan, budget, tasks, guests, team, bookings, saved] = await Promise.all([
    supabase.from("wedding_plans").select("*").eq("id", planId).single(),
    supabase.from("budget_items").select("*").eq("plan_id", planId).order("created_at"),
    supabase.from("tasks").select("*").eq("plan_id", planId).order("due_date"),
    supabase.from("guests").select("*").eq("plan_id", planId).order("name"),
    supabase.from("team_members").select("*").eq("plan_id", planId).order("name"),
    supabase.from("bookings").select(`*, vendors!bookings_vendor_id_fkey(business_name, city, state, ${VENDOR_CONTACT_SELECT})`).eq("plan_id", planId),
    supabase.from("saved_vendors").select(`vendors(business_name, city, state, categories, ${VENDOR_CONTACT_SELECT})`).eq("plan_id", planId),
  ]);
  if (plan.error || !plan.data) throw new Error("Could not load plan");

  const p = plan.data;
  const c = p.currency;
  const items = budget.data ?? [];
  const totals = budgetTotals(items, Number(p.total_budget));
  const achieved = items.filter((b) => b.achieved).length;
  const paid = totals.paid + Number(p.amount_paid ?? 0);
  const bookingRows = (bookings.data ?? []) as unknown as Booking[];
  const feesAgreed = bookingRows.reduce((s, b) => s + Number(b.agreed_fee ?? 0), 0);
  const feesReceived = bookingRows.reduce((s, b) => s + Number(b.amount_received ?? 0), 0);

  // Milestone schedule: deposit, milestones and balance per booked vendor.
  const schedule = bookingRows.length
    ? ((await supabase.from("booking_payments").select("*").in("booking_id", bookingRows.map((b) => b.id)).order("sort")).data ?? [])
    : [];
  const vendorNameByBooking = new Map(bookingRows.map((b) => [b.id, b.vendors?.business_name ?? "Vendor"]));
  const milestoneBalance = schedule.reduce((s, p) => s + Math.max(0, Number(p.amount) - Number(p.paid)), 0);
  const milestoneRows = schedule.map((p) => [
    vendorNameByBooking.get(p.booking_id) ?? "Vendor",
    p.label,
    niceDate(p.due_date),
    money(p.amount, c),
    money(p.paid, c),
    money(Math.max(0, Number(p.amount) - Number(p.paid)), c),
    milestoneState({ amount: p.amount, paid: p.paid, due_date: p.due_date }),
  ]);

  const savedVendors = ((saved.data ?? []) as unknown as { vendors: VendorContact | null }[])
    .map((s) => s.vendors)
    .filter((v): v is VendorContact => !!v);

  const contracted = bookingRows
    .filter((b) => ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(b.status))
    .map((b) => [
      b.vendors?.business_name ?? "Vendor",
      b.service,
      vendorPhone(b.vendors) ?? "—",
      [b.vendors?.city, b.vendors?.state].filter(Boolean).join(", ") || "—",
      BOOKING_STATUS_LABEL[b.status] ?? b.status,
      money(b.agreed_fee ?? 0, c),
      money(b.amount_received, c),
      money(Math.max(0, Number(b.agreed_fee ?? 0) - Number(b.amount_received)), c),
    ]);

  // Payout accounts are readable only for vendors this plan has actually booked.
  const vendorIds = [...new Set(bookingRows.map((b) => b.vendor_id))];
  const payouts = vendorIds.length
    ? (await supabase.from("vendor_payout_accounts").select("*").in("vendor_id", vendorIds)).data ?? []
    : [];
  const payoutByVendor = new Map(payouts.map((p) => [p.vendor_id, p]));

  const payoutRows = bookingRows
    .filter((b) => ["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(b.status) && payoutByVendor.has(b.vendor_id))
    .map((b) => {
      const account = payoutByVendor.get(b.vendor_id)!;
      return [
        b.vendors?.business_name ?? "Vendor",
        b.service,
        account.bank_name,
        account.account_number,
        account.account_name,
        money(Math.max(0, Number(b.agreed_fee ?? 0) - Number(b.amount_received)), c),
      ];
    });

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.couple_names)} — Wedding Package</title>
<style>${STYLE}</style></head><body>
${HEADING(`${p.couple_names} ${p.hashtag ?? ""}`, `${p.wedding_type} wedding · ${niceDate(p.wedding_date)} · ${[p.venue, p.city, p.state].filter(Boolean).join(", ")}`)}
<p class="meta">Expected guests: ${esc(p.guest_count ?? "—")} · Budget: ${esc(money(p.total_budget, c))} · Items achieved: ${achieved}/${items.length} · Status: ${esc(p.status)}</p>

<h2>Payment summary</h2>
${table(
  ["Item", "Amount"],
  [
    ["Total wedding budget", money(p.total_budget, c)],
    ["Paid on budget items", money(totals.paid, c)],
    ["Paid at plan level", money(p.amount_paid, c)],
    ["Total paid", money(paid, c)],
    ["Outstanding on budget items", money(totals.outstanding, c)],
    ["Vendor fees agreed", money(feesAgreed, c)],
    ["Vendor fees received", money(feesReceived, c)],
    ["Vendor balance outstanding", money(Math.max(0, feesAgreed - feesReceived), c)],
    ["Milestone balance due", money(milestoneBalance, c)],
    ["Overall payment status", paymentState(Math.max(Number(p.total_budget), feesAgreed), paid + feesReceived)],
  ],
)}

<h2>Budget</h2>
${table(
  ["Achieved", "Category", "Description", "Estimated", "Actual", "Paid", "Balance"],
  items.map((b) => [
    b.achieved ? "✔ Achieved" : "—",
    b.category,
    b.description ?? "",
    money(b.estimated, c),
    money(b.actual, c),
    money(b.paid, c),
    money(Math.max(0, Number(b.actual || b.estimated) - Number(b.paid)), c),
  ]),
)}

<h2>Saved vendors</h2>
${table(
  ["Vendor", "Categories", "Phone", "Location"],
  savedVendors.map((v) => [v.business_name ?? "", (v.categories ?? []).join(", "), vendorPhone(v) ?? "—", [v.city, v.state].filter(Boolean).join(", ") || "—"]),
)}

<h2>Contracted vendors & confirmed services</h2>
${table(["Vendor", "Service", "Phone", "Location", "Booking status", "Agreed fee", "Received", "Balance"], contracted)}

<h2>Vendor payment schedule</h2>
${table(["Vendor", "Milestone", "Due", "Amount", "Received", "Outstanding", "Status"], milestoneRows)}

<h2>Where to pay</h2>
<p class="meta">Transfer directly to each vendor's Nigerian bank account, then record the payment on the booking.</p>
${table(["Vendor", "Service", "Bank", "Account number", "Account name", "Balance to pay"], payoutRows)}

<h2>All booking requests</h2>
${table(
  ["Vendor", "Service", "Requested", "Status"],
  bookingRows.map((b) => [
    b.vendors?.business_name ?? "Vendor",
    b.service,
    b.requested_at ? new Date(b.requested_at).toLocaleString() : "—",
    BOOKING_STATUS_LABEL[b.status] ?? b.status,
  ]),
)}

<h2>Checklist</h2>
${table(["Task", "Due", "Priority", "Done"], (tasks.data ?? []).map((t) => [t.name, niceDate(t.due_date), t.priority, t.done ? "Yes" : "No"]))}

<h2>Guests</h2>
${table(["Name", "Group", "Party", "Invitation", "RSVP"], (guests.data ?? []).map((g) => [g.name, g.group_name, g.party_size, g.invitation_status, g.rsvp_status]))}

<h2>Wedding team</h2>
${table(["Name", "Role", "Responsibilities"], (team.data ?? []).map((t) => [t.name, t.role, t.responsibilities]))}

<footer>Generated by 9Ja Wedding Planner on ${new Date().toLocaleString()}. ${paymentNote()}</footer>
</body></html>`;

  download(safeFilename(p.couple_names, "wedding-package"), html);
}

// Builds the vendor's printable client dossier: booked couples, contracted services,
// appointments and the payment audit per client.
export async function downloadVendorPackage(vendorId: string) {
  const [vendor, bookings, appointments, services, payoutResult] = await Promise.all([
    supabase.from("vendors").select(`*, ${VENDOR_CONTACT_SELECT}`).eq("id", vendorId).single(),
    supabase
      .from("bookings")
      .select("*, wedding_plans(couple_names, wedding_type, wedding_date, venue, city, state)")
      .eq("vendor_id", vendorId)
      .order("wedding_date"),
    supabase.from("appointments").select("*, bookings(couple_names)").eq("vendor_id", vendorId).order("starts_at"),
    supabase.from("vendor_services").select("*").eq("vendor_id", vendorId).order("category"),
    supabase.from("vendor_payout_accounts").select("*").eq("vendor_id", vendorId).maybeSingle(),
  ]);
  if (vendor.error || !vendor.data) throw new Error("Could not load vendor profile");

  const v = vendor.data;
  const rows = (bookings.data ?? []) as unknown as Booking[];
  const agreed = rows.reduce((s, b) => s + Number(b.agreed_fee ?? 0), 0);
  const received = rows.reduce((s, b) => s + Number(b.amount_received ?? 0), 0);

  const clientSchedule = rows.length
    ? ((await supabase.from("booking_payments").select("*").in("booking_id", rows.map((b) => b.id)).order("sort")).data ?? [])
    : [];
  const clientNameByBooking = new Map(rows.map((b) => [b.id, b.wedding_plans?.couple_names ?? "Client"]));
  const scheduleBalance = clientSchedule.reduce((s, p) => s + Math.max(0, Number(p.amount) - Number(p.paid)), 0);
  const scheduleRows = clientSchedule.map((p) => [
    clientNameByBooking.get(p.booking_id) ?? "Client",
    p.label,
    niceDate(p.due_date),
    money(p.amount),
    money(p.paid),
    money(Math.max(0, Number(p.amount) - Number(p.paid))),
    milestoneState({ amount: p.amount, paid: p.paid, due_date: p.due_date }),
  ]);

  const coupleRows = rows.map((b) => [
    b.wedding_plans?.couple_names ?? b.vendors?.business_name ?? "Client",
    niceDate(b.wedding_plans?.wedding_date ?? b.wedding_date),
    b.wedding_plans?.wedding_type ?? "—",
    [b.wedding_plans?.venue, b.wedding_plans?.city, b.wedding_plans?.state].filter(Boolean).join(", ") || "—",
    b.service,
    BOOKING_STATUS_LABEL[b.status] ?? b.status,
  ]);

  const serviceRows = rows.map((b) => [b.wedding_plans?.couple_names ?? "Client", b.service, b.location ?? "—", b.status === "COMPLETED" ? "Delivered" : `In progress (${BOOKING_STATUS_LABEL[b.status] ?? b.status})`]);

  const appointmentRows = (appointments.data ?? []).map((a) => {
    const booking = (a as unknown as { bookings?: { couple_names?: string | null } }).bookings;
    return [booking?.couple_names ?? "Client", new Date(a.starts_at).toLocaleString(), a.type, a.location ?? "—", a.status];
  });

  const auditRows = rows.map((b) => {
    const fee = Number(b.agreed_fee ?? 0);
    const got = Number(b.amount_received ?? 0);
    return [
      b.wedding_plans?.couple_names ?? "Client",
      b.service,
      money(fee),
      money(got),
      money(Math.max(0, fee - got)),
      paymentState(fee, got),
    ];
  });

  const account = payoutResult.data;
  const payout = account
    ? `${account.bank_name} · ${account.account_number} · ${account.account_name}`
    : "No payout account on file yet — add one on the Profile tab of your dashboard.";

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(v.business_name)} — Client Package</title>
<style>${STYLE}</style></head><body>
${HEADING(v.business_name, `${(v.categories ?? []).join(", ")} · ${[v.city, v.state].filter(Boolean).join(", ") || "Nigeria"} · ${vendorPhone(v) ?? "No phone on file"}`)}
<p class="meta"><span class="badge">${esc(v.status)}</span> ${esc(v.price_range ?? "")}</p>
<p class="meta"><strong>Payout account:</strong> ${esc(payout)}</p>

<h2>Payment audit</h2>
${table(
  ["Item", "Amount"],
  [
    ["Agreed fees (all clients)", money(agreed)],
    ["Amount received", money(received)],
    ["Outstanding balance", money(Math.max(0, agreed - received))],
    ["Milestone balance due", money(scheduleBalance)],
    ["Payment status", paymentState(agreed, received)],
  ],
)}
${table(["Client", "Service", "Agreed fee", "Amount received", "Outstanding", "Status"], auditRows)}

<h2>Payment schedule</h2>
${table(["Client", "Milestone", "Due", "Amount", "Received", "Outstanding", "Status"], scheduleRows)}

<h2>Booked couples</h2>
${table(["Couple", "Wedding date", "Wedding type", "Venue", "Service", "Booking status"], coupleRows)}

<h2>Contracted services & deliverables</h2>
${table(["Client", "Service", "Location", "Delivery"], serviceRows)}

<h2>Appointment schedule</h2>
${table(["Client", "When", "Type", "Location", "Status"], appointmentRows)}

<h2>Service catalogue</h2>
${table(
  ["Service", "Category", "Price", "Description"],
  (services.data ?? []).map((s) => [s.name, s.category, s.price ?? "—", s.description ?? ""]),
)}

<footer>Generated by 9Ja Wedding Planner on ${new Date().toLocaleString()} for ${esc(v.business_name)}. ${paymentNote()}</footer>
</body></html>`;

  download(safeFilename(v.business_name, "client-package"), html);
}
