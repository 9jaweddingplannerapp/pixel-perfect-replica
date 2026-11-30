export const NG_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River",
  "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT - Abuja", "Gombe", "Imo", "Jigawa", "Kaduna",
  "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun",
  "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export function money(n: number | null | undefined, currency = "NGN") {
  const v = Number(n ?? 0);
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);
  } catch {
    return `${currency} ${v.toLocaleString()}`;
  }
}

export function niceDate(d: string | null | undefined) {
  if (!d) return "Date not set";
  return new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

// Whole days from today to a wedding date; negative once the date has passed.
export function daysUntil(d: string | null | undefined) {
  if (!d) return null;
  const target = new Date(`${d}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / 86400000);
}

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  PENDING_VENDOR_CONFIRMATION: "Awaiting vendor",
  CONFIRMED: "Confirmed",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  DECLINED: "Declined",
  RESCHEDULE_REQUESTED: "Reschedule requested",
};

export const SERVICE_METHODS = ["HOME SERVICE", "WALK-IN", "VENDOR LOCATION", "EVENT/VENUE SERVICE"] as const;
