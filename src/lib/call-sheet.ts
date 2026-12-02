import { supabase } from "@/integrations/supabase/client";
import { niceDate } from "./ng";
import { sortProgram } from "./wedding-program";
import { vendorPhone, VENDOR_CONTACT_SELECT } from "./vendor-contact";

/** Only signed work belongs on a day-of sheet; pending or declined requests do not. */
export const CALL_SHEET_STATUSES = ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] as const;

export type CallSheetVendorContact = {
  business_name?: string | null;
  phone?: string | null;
  /** Present only when RLS allows this reader to see the number (booking participants). */
  vendor_contacts?: { phone?: string | null } | { phone?: string | null }[] | null;
  city?: string | null;
  state?: string | null;
  categories?: string[] | null;
};

export type CallSheetBooking = {
  id: string;
  vendor_id?: string | null;
  service: string;
  status: string;
  details: string | null;
  notes: string | null;
  requested_at: string | null;
  wedding_date: string | null;
  location: string | null;
  vendors?: CallSheetVendorContact | null;
};

export type CallSheetAppointment = {
  id: string;
  booking_id: string;
  starts_at: string;
  location: string | null;
  type: string;
  status: string;
  notes: string | null;
};

export type CallSheetEvent = {
  id: string;
  vendor_id?: string | null;
  booking_id?: string | null;
  ceremony: string;
  title: string;
  start_time: string | null;
  duration_minutes: number | null;
  owner: string | null;
  notes: string | null;
  done: boolean;
  sort_order: number;
};

export type CallSheetVendor = {
  bookingId: string;
  vendorName: string;
  service: string;
  phone: string | null;
  where: string;
  arrival: string | null;
  arrivalSource: "appointment" | "booking" | "none";
  appointments: CallSheetAppointment[];
  notes: string[];
  /** Timeline items tagged to this vendor (or its booking), in time order. */
  events: CallSheetEvent[];
};

export type CallSheet = {
  vendors: CallSheetVendor[];
  /** Timeline items that belong to no vendor — printed once as the whole-day running order. */
  programme: CallSheetEvent[];
  stats: { vendors: number; withArrival: number; appointments: number; events: number; tagged: number };
};

/** Lagos wall-clock time for an instant; the sheet is printed for the day, not a timezone. */
export function callSheetTime(iso: string | null | undefined): string {
  if (!iso) return "Time not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Time not set";
  return d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
}

// Joins the where-parts without repeating the same city/state twice.
function place(parts: (string | null | undefined)[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const value = part?.trim();
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
  }
  return out.join(", ");
}

/**
 * Builds the sheet from what the plan already holds: confirmed bookings anchor one row per
 * vendor, the earliest live appointment is the arrival time (booking request time is the
 * fallback), and the day-of timeline becomes the running order, split between the vendors
 * items are tagged to and the whole-day programme.
 */
export function buildCallSheet(
  bookings: CallSheetBooking[],
  appointments: CallSheetAppointment[],
  events: CallSheetEvent[],
): CallSheet {
  const live = bookings.filter((b) => (CALL_SHEET_STATUSES as readonly string[]).includes(b.status));

  const byBooking = new Map<string, CallSheetAppointment[]>();
  for (const appt of appointments) {
    if (appt.status === "cancelled") continue;
    byBooking.set(appt.booking_id, [...(byBooking.get(appt.booking_id) ?? []), appt]);
  }

  const vendors: CallSheetVendor[] = live.map((booking) => {
    const appts = [...(byBooking.get(booking.id) ?? [])].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const arrival = appts[0]?.starts_at ?? booking.requested_at ?? null;
    const notes = [
      booking.details,
      booking.notes,
      ...appts.map((a) => a.notes),
    ].filter((n): n is string => !!n && n.trim() !== "");

    return {
      bookingId: booking.id,
      vendorName: booking.vendors?.business_name?.trim() || "Vendor",
      service: booking.service,
      phone: vendorPhone(booking.vendors),
      where: place([appts[0]?.location, booking.location, booking.vendors?.city, booking.vendors?.state]) || "Location not set",
      arrival,
      arrivalSource: appts[0] ? "appointment" : booking.requested_at ? "booking" : "none",
      appointments: appts,
      notes,
      events: [],
    };
  });

  vendors.sort((a, b) => {
    if (a.arrival && b.arrival) return a.arrival.localeCompare(b.arrival) || a.vendorName.localeCompare(b.vendorName);
    if (a.arrival) return -1;
    if (b.arrival) return 1;
    return a.vendorName.localeCompare(b.vendorName);
  });

  // A tagged item is printed once: under its booking when it has one, otherwise under the
  // first confirmed booking for that vendor. Everything else is the whole-day running order.
  const sortedEvents = sortProgram(events) as CallSheetEvent[];
  const assigned = new Set<string>();
  const claimedVendor = new Set<string>();

  for (const vendor of vendors) {
    const booking = live.find((b) => b.id === vendor.bookingId);
    const own = sortedEvents.filter((e) => e.booking_id && e.booking_id === vendor.bookingId);
    const vendorOnly =
      booking?.vendor_id && !claimedVendor.has(booking.vendor_id)
        ? sortedEvents.filter((e) => !e.booking_id && e.vendor_id === booking.vendor_id)
        : [];
    if (booking?.vendor_id) claimedVendor.add(booking.vendor_id);
    vendor.events = [...own, ...vendorOnly];
    for (const e of vendor.events) assigned.add(e.id);
  }

  const programme = sortedEvents.filter((e) => !assigned.has(e.id));

  return {
    vendors,
    programme,
    stats: {
      vendors: vendors.length,
      withArrival: vendors.filter((v) => v.arrivalSource !== "none").length,
      appointments: vendors.reduce((n, v) => n + v.appointments.length, 0),
      events: sortedEvents.length,
      tagged: assigned.size,
    },
  };
}

type CallSheetPlan = {
  couple_names?: string | null;
  hashtag?: string | null;
  wedding_date?: string | null;
  wedding_type?: string | null;
  venue?: string | null;
  city?: string | null;
  state?: string | null;
  guest_count?: number | null;
  vendors?: {
    business_name?: string | null;
    phone?: string | null;
    vendor_contacts?: { phone?: string | null } | { phone?: string | null }[] | null;
  } | null;
};

function esc(s: unknown) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function table(heads: string[], rows: unknown[][], empty = "None recorded.") {
  if (!rows.length) return `<p class="empty">${esc(empty)}</p>`;
  return `<table><thead><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

const STYLE = `
body{font-family:Georgia,serif;max-width:960px;margin:28px auto;padding:0 18px;color:#14352a}
h1{color:#12442f;margin:0 0 2px;font-size:26px}
h2{border-bottom:2px solid #c9a24a;padding-bottom:3px;margin:26px 0 8px;font-size:18px;color:#12442f}
h3{margin:14px 0 2px;font-size:15px}
p.meta{color:#556;font-size:12px;margin:2px 0}
table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}
th,td{border:1px solid #d9d4c6;padding:5px 6px;text-align:left;vertical-align:top}
th{background:#f6efdf;font-size:11px;text-transform:uppercase;letter-spacing:0.04em}
.card{border:1px solid #d9d4c6;border-radius:8px;padding:10px 12px;margin-top:10px;break-inside:avoid}
.card p{margin:2px 0;font-size:12px}
.tag{display:inline-block;border:1px solid #c9a24a;border-radius:10px;padding:0 7px;font-size:10px;color:#7a5d17}
ul{margin:4px 0 0 16px;padding:0;font-size:12px}
.empty{font-size:12px;color:#666;font-style:italic}
@media print{
  body{margin:0;padding:0 10mm}
  h2{break-after:avoid}
  .card{break-inside:avoid}
  thead{display:table-header-group}
}
`;

/** Fetches the plan, confirmed bookings, appointments and timeline, then prints the sheet. */
export async function downloadCallSheet(planId: string) {
  const [planResult, bookings, appointments, timeline] = await Promise.all([
    supabase
      .from("wedding_plans")
      .select(`*, vendors!wedding_plans_planner_id_fkey(business_name, ${VENDOR_CONTACT_SELECT})`)
      .eq("id", planId)
      .single(),
    supabase
      .from("bookings")
      .select(`*, vendors!bookings_vendor_id_fkey(business_name, city, state, categories, ${VENDOR_CONTACT_SELECT})`)
      .eq("plan_id", planId),
    supabase.from("appointments").select("*").eq("plan_id", planId),
    supabase.from("plan_timeline").select("*").eq("plan_id", planId),
  ]);

  if (planResult.error || !planResult.data) throw new Error("Could not load the plan");
  const plan = planResult.data as unknown as CallSheetPlan;
  const sheet = buildCallSheet(
    (bookings.data ?? []) as unknown as CallSheetBooking[],
    (appointments.data ?? []) as unknown as CallSheetAppointment[],
    (timeline.data ?? []) as unknown as CallSheetEvent[],
  );

  const heading = [plan.venue, plan.city, plan.state].filter(Boolean).join(", ") || "Venue not set";
  const plannerPhone = vendorPhone(plan.vendors);
  const planner = plan.vendors
    ? `${plan.vendors.business_name ?? "Event planner"}${plannerPhone ? ` · ${plannerPhone}` : ""}`
    : "No planner assigned";

  const arrivalRows = sheet.vendors.map((v) => [
    v.arrival ? callSheetTime(v.arrival) : "Not set",
    v.vendorName,
    v.service,
    v.phone ?? "No phone on file",
    v.where,
    v.notes[0] ?? "",
  ]);

  const vendorCards = sheet.vendors
    .map((v) => {
      const appts = v.appointments.length
        ? `<ul>${v.appointments
            .map((a) => `<li>${esc(callSheetTime(a.starts_at))} — ${esc(a.type)}${a.location ? ` · ${esc(a.location)}` : ""}${a.notes ? ` · ${esc(a.notes)}` : ""}</li>`)
            .join("")}</ul>`
        : `<p class="meta">No appointment booked; arrival taken from the booking request.</p>`;
      const notes = v.notes.length ? `<ul>${v.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : `<p class="meta">No service notes.</p>`;
      const runningOrder = v.events.length
        ? `<ul>${v.events
            .map((e) => `<li>${esc(e.start_time ?? "—")} — ${esc(e.title)}${e.owner ? ` · ${esc(e.owner)}` : ""}${e.done ? " · confirmed" : ""}</li>`)
            .join("")}</ul>`
        : `<p class="meta">No timeline items tagged to this vendor.</p>`;
      return `<div class="card">
        <h3>${esc(v.vendorName)} <span class="tag">${esc(v.service)}</span></h3>
        <p><strong>Arrival:</strong> ${esc(v.arrival ? callSheetTime(v.arrival) : "Not set")} <span class="meta">(${esc(v.arrivalSource === "appointment" ? "appointment" : v.arrivalSource === "booking" ? "booking request" : "no time recorded")})</span></p>
        <p><strong>Contact:</strong> ${esc(v.phone ?? "No phone on file")}</p>
        <p><strong>Where:</strong> ${esc(v.where)}</p>
        <p><strong>Appointments:</strong></p>${appts}
        <p><strong>Service notes:</strong></p>${notes}
        <p><strong>Running order for ${esc(v.vendorName)}:</strong></p>${runningOrder}
      </div>`;
    })
    .join("");

  const groups = new Map<string, CallSheetEvent[]>();
  for (const event of sheet.programme) groups.set(event.ceremony, [...(groups.get(event.ceremony) ?? []), event]);
  const programmeHtml = [...groups]
    .map(([ceremony, items]) => {
      const rows = items.map((e) => [
        e.start_time ?? "—",
        e.title,
        e.owner ?? "—",
        e.notes ?? "",
        e.done ? "Confirmed" : "TBC",
      ]);
      return `<h3>${esc(ceremony)}</h3>${table(["Time", "Item", "Who", "Notes", "Status"], rows)}`;
    })
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(plan.couple_names)} — Day-of call sheet</title>
<style>${STYLE}</style></head><body>
<h1>Day-of call sheet — ${esc(plan.couple_names)}</h1>
<p class="meta">${esc(niceDate(plan.wedding_date))} · ${esc(plan.wedding_type ?? "Wedding")} · ${esc(heading)}${plan.guest_count ? ` · ${esc(plan.guest_count)} guests` : ""}</p>
<p class="meta"><strong>Planner:</strong> ${esc(planner)} · <strong>Generated:</strong> ${esc(new Date().toLocaleString("en-NG"))}</p>
<p class="meta">${sheet.stats.vendors} confirmed vendor${sheet.stats.vendors === 1 ? "" : "s"} · ${sheet.stats.appointments} appointment${sheet.stats.appointments === 1 ? "" : "s"} · ${sheet.stats.events} programme item${sheet.stats.events === 1 ? "" : "s"} (${sheet.stats.tagged} tagged to a vendor). Only confirmed bookings are listed.</p>

<h2>Vendor arrivals</h2>
${table(["Arrival", "Vendor", "Service", "Contact", "Where", "First note"], arrivalRows, "No confirmed vendors yet. Confirm a booking first.")}

<h2>Vendor detail</h2>
${vendorCards || '<p class="empty">No confirmed vendors yet.</p>'}

<h2>Whole-day running order</h2>
<p class="meta">Items not tagged to a vendor. Tag an item on the day-of timeline to move it under that vendor.</p>
${programmeHtml || '<p class="empty">No untagged programme items.</p>'}

<p class="meta">Contacts are as entered by the couple, planner and vendors. 9Ja Wedding Planner does not verify phone numbers or hold funds.</p>
</body></html>`;

  const blob = new Blob([html], { type: "text/html" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${String(plan.couple_names ?? "wedding").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}-call-sheet.html`;
  a.click();
  URL.revokeObjectURL(a.href);
}
