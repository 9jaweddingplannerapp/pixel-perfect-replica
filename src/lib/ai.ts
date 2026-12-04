/**
 * The AI planner's shared brain: the Nigerian-wedding system prompt, the model id and the plan
 * context string. Kept out of the route so the streaming endpoint and its tests read the same
 * words.
 */

/**
 * Gateway model. The planner runs on the Responses surface through Lovable's gateway; this is
 * the current standard model there. `AI_MODEL` overrides it without touching the prompt, and
 * it is read per request so the module is safe to import anywhere.
 */
export const DEFAULT_AI_MODEL = "openai/gpt-6.1-sol";

export function aiModel(): string {
  return process.env.AI_MODEL?.trim() || DEFAULT_AI_MODEL;
}

export const AI_SYSTEM = `You are the 9Ja Wedding Planner AI assistant, an expert in Nigerian weddings (traditional rites such as introduction, engagement/igba nkwu/idana, church or court white weddings, receptions, aso ebi, and regional customs across Yoruba, Igbo, Hausa, Edo, Urhobo, Efik and other cultures).
Rules:
- Use the couple's saved wedding details provided below.
- NEVER output budget tables, cost line items, markdown tables or naira breakdowns. The couple's real budget lives in the dedicated Budget tab at /plans/<planId>/budget, where their auto-generated Nigerian budget items, achieved checkboxes, payments and balances are tracked. If they ask about costs, allocations, spending, payments or balances, briefly name the categories to consider and send them to that Budget tab to see and edit the actual figures.
- Never invent vendor names, quotes, availability, or claim any booking has been made.
- Be practical, warm and concise. Use markdown headings and bullet lists.
- Point couples to the right workspace tab (Budget, Vendors, Bookings, Checklist, Guests, Wedding Team) instead of reproducing that data in chat.
When asked for a full plan, include: overview, the vendor categories to budget for (no amounts), timeline, checklist, guest-planning guidance, payment schedule guidance, cost-saving tips, cultural considerations and next steps. Do not build a budget table; direct them to their Budget tab.`;

export type PlanFacts = {
  couple_names: string;
  hashtag: string | null;
  wedding_type: string;
  wedding_date: string | null;
  venue: string | null;
  city: string | null;
  state: string | null;
  guest_count: number | null;
  total_budget: number;
  currency: string | null;
  amount_paid: number;
  cultural_requirements: string | null;
  priorities: string | null;
  notes: string | null;
};

/** The live plan figures the assistant is allowed to see, on one line. */
export function planDetails(plan: PlanFacts): string {
  return `Couple: ${plan.couple_names}; Hashtag: ${plan.hashtag ?? "-"}; Type: ${plan.wedding_type}; Date: ${plan.wedding_date ?? "not set"}; Location: ${[plan.venue, plan.city, plan.state].filter(Boolean).join(", ")}; Guests: ${plan.guest_count ?? "unknown"}; Total budget: ${plan.total_budget} ${plan.currency}; Already paid: ${plan.amount_paid}; Cultural requirements: ${plan.cultural_requirements ?? "-"}; Priorities: ${plan.priorities ?? "-"}; Notes: ${plan.notes ?? "-"}`;
}

/** A readable message for a gateway failure, instead of a raw provider string. */
export function aiErrorMessage(error: unknown): string {
  const message = String((error as Error)?.message ?? error);
  if (message.includes("429")) return "The AI is busy. Please try again in a minute.";
  if (message.includes("402")) return "AI usage limit reached for this app.";
  return "AI is unavailable right now. Please try again.";
}
