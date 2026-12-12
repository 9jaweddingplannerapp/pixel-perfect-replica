/**
 * The server-side rate limits, in one place so the server functions, the database call and
 * the tests agree. `rate_limit_hit()` (migration `0036`) counts per signed-in account; a
 * caller can only raise its own counter.
 */

export type RateLimitRule = {
  bucket: string;
  /** Calls allowed inside one window. */
  max: number;
  windowSeconds: number;
  /** What the person sees when the limit is reached. */
  message: string;
};

export const RATE_LIMITS: Record<"lifecycleEmail" | "aiChat" | "adminInviteLookup", RateLimitRule> = {
  lifecycleEmail: {
    bucket: "lifecycle-email",
    max: 20,
    windowSeconds: 600,
    message: "You have sent a lot of booking alerts in a short time. Wait ten minutes and try again.",
  },
  aiChat: {
    bucket: "ai-chat",
    max: 20,
    windowSeconds: 600,
    message: "The AI planner is taking a short break. Try again in a few minutes.",
  },
  adminInviteLookup: {
    bucket: "admin-invite-preview",
    max: 30,
    windowSeconds: 3600,
    message: "Too many invitation links were opened from this account. Try again later.",
  },
};

export function isRateLimited(used: number, max: number): boolean {
  return used >= max;
}

/** How long to wait, in words, for a person who hit the limit. */
export function retryHint(rule: RateLimitRule): string {
  const minutes = Math.max(1, Math.round(rule.windowSeconds / 60));
  return minutes === 1 ? "Try again in a minute." : `Try again in about ${minutes} minutes.`;
}
