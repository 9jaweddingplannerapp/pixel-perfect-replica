export const CEREMONIES = ["Traditional", "White Wedding", "Reception", "Other"] as const;
export type Ceremony = (typeof CEREMONIES)[number];

export type ProgramItem = {
  ceremony: Ceremony;
  title: string;
  start_time: string;
  duration_minutes: number;
  owner: string | null;
};

// A working starting programme for a Nigerian wedding day. Couples edit, reorder and delete.
const TRADITIONAL: ProgramItem[] = [
  { ceremony: "Traditional", title: "Arrival of the groom's family", start_time: "10:00", duration_minutes: 30, owner: "Groom's family" },
  { ceremony: "Traditional", title: "Introduction of both families", start_time: "10:30", duration_minutes: 30, owner: "MC" },
  { ceremony: "Traditional", title: "Letter reading", start_time: "11:00", duration_minutes: 20, owner: "Family spokesman" },
  { ceremony: "Traditional", title: "Presentation of dowry / eru iyawo", start_time: "11:20", duration_minutes: 40, owner: "Bride's family" },
  { ceremony: "Traditional", title: "Bride's entrance", start_time: "12:10", duration_minutes: 20, owner: "Bride's family" },
  { ceremony: "Traditional", title: "Engagement cake cutting", start_time: "12:40", duration_minutes: 20, owner: "Couple" },
  { ceremony: "Traditional", title: "Spraying & dancing", start_time: "13:00", duration_minutes: 60, owner: "MC / DJ" },
];

const WHITE: ProgramItem[] = [
  { ceremony: "White Wedding", title: "Church ceremony", start_time: "10:00", duration_minutes: 120, owner: "Church" },
  { ceremony: "White Wedding", title: "Photoshoot", start_time: "12:30", duration_minutes: 60, owner: "Photographer" },
  { ceremony: "White Wedding", title: "Reception entrance", start_time: "14:00", duration_minutes: 30, owner: "MC" },
  { ceremony: "White Wedding", title: "Father-daughter dance", start_time: "14:40", duration_minutes: 15, owner: "Bride's father" },
  { ceremony: "White Wedding", title: "Toast & speeches", start_time: "15:00", duration_minutes: 40, owner: "MC" },
  { ceremony: "White Wedding", title: "Food service", start_time: "15:45", duration_minutes: 60, owner: "Caterer" },
  { ceremony: "White Wedding", title: "After-party", start_time: "20:00", duration_minutes: 180, owner: "DJ" },
];

/** Starter rows for a plan's day-of timeline, based on the wedding type. */
export function seedProgram(weddingType: string): ProgramItem[] {
  if (weddingType === "Traditional") return TRADITIONAL;
  if (weddingType === "White") return WHITE;
  return [...TRADITIONAL, ...WHITE];
}

export function sortProgram<T extends { start_time: string | null; sort_order: number }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    const at = a.start_time ?? "99:99";
    const bt = b.start_time ?? "99:99";
    return at === bt ? a.sort_order - b.sort_order : at.localeCompare(bt);
  });
}

export function formatStart(time: string | null, minutes: number | null) {
  if (!time) return minutes ? `${minutes} min` : "Time not set";
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h)) return time;
  const label = new Date(2000, 0, 1, h, m || 0).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return minutes ? `${label} · ${minutes} min` : label;
}
