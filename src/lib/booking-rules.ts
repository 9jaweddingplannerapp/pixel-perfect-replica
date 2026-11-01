// Mirrors the database guard on bookings. Used to decide which buttons to show.
export type BookingStatus =
  | "PENDING_VENDOR_CONFIRMATION" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED"
  | "CANCELLED" | "DECLINED" | "RESCHEDULE_REQUESTED";

export function vendorNextStatuses(s: BookingStatus): BookingStatus[] {
  if (s === "PENDING_VENDOR_CONFIRMATION") return ["CONFIRMED", "DECLINED", "RESCHEDULE_REQUESTED"];
  if (s === "CONFIRMED") return ["IN_PROGRESS", "RESCHEDULE_REQUESTED", "CANCELLED"];
  if (s === "IN_PROGRESS") return ["COMPLETED"];
  return [];
}

export function clientNextStatuses(s: BookingStatus): BookingStatus[] {
  const out: BookingStatus[] = [];
  if (s === "RESCHEDULE_REQUESTED") out.push("PENDING_VENDOR_CONFIRMATION");
  if (["PENDING_VENDOR_CONFIRMATION", "CONFIRMED", "RESCHEDULE_REQUESTED"].includes(s)) out.push("CANCELLED");
  return out;
}

export const MAX_VENDOR_CATEGORIES = 3;
export function validCategoryCount(cats: string[]) {
  return cats.length >= 1 && cats.length <= MAX_VENDOR_CATEGORIES;
}
