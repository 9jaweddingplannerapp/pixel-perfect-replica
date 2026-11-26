import type { Json } from "@/integrations/supabase/types";

export const DAILY_PLAN_EDITS = 10;
export const DAILY_AI_QUESTIONS = 30;
export const DAILY_RESET_LABEL = "12:00 AM WAT";

export type DailyUsage = { edits: number; ai: number };

function count(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// Reads the jsonb returned by public.my_usage_today(_plan).
export function parseUsage(value: Json | null | undefined): DailyUsage {
  if (!value || Array.isArray(value) || typeof value !== "object") return { edits: 0, ai: 0 };
  const record = value as Record<string, Json | undefined>;
  return { edits: count(record.edits), ai: count(record.ai) };
}

export function remainingUsage(used: number, limit: number): number {
  return Math.max(0, limit - used);
}

export function usageMessage(used: number, limit: number, noun: string): string {
  return `You have ${remainingUsage(used, limit)} of ${limit} ${noun} remaining today (resets at ${DAILY_RESET_LABEL}).`;
}
