type Item = { estimated: number | string; actual: number | string; paid: number | string };

// Outstanding per item = (actual if entered, otherwise estimate) minus paid, never negative.
export function budgetTotals(items: Item[], budget: number) {
  let estimated = 0, actual = 0, paid = 0, outstanding = 0;
  for (const i of items) {
    const e = Number(i.estimated), a = Number(i.actual), p = Number(i.paid);
    estimated += e; actual += a; paid += p;
    outstanding += Math.max(0, (a || e) - p);
  }
  return { budget, estimated, actual, paid, outstanding, remaining: budget - (actual || estimated) };
}

export type SeedItem = { category: string; description: string; estimated: number; percent: number };

// Nigerian wedding starter split. Percentages add up to 100.
const SEED_BUCKETS = [
  { category: "Catering", percent: 30, label: "Catering & small chops / drinks" },
  { category: "Venue", percent: 15, label: "Venue & canopies / rentals" },
  { category: "Attire & Aso Ebi", percent: 15, label: "Attire, aso ebi, groom agbada & bridal gown" },
  { category: "Photography & Video", percent: 12, label: "Photography & cinematic video" },
  { category: "Decor", percent: 10, label: "Decor, stage & floral accents" },
  { category: "Entertainment", percent: 8, label: "MC, live band & DJ" },
  { category: "Traditional items", percent: 5, label: "Traditional rites / bride price / souvenirs" },
  { category: "Other", percent: 5, label: "Emergency & security" },
] as const;

const TYPE_VARIANTS: Record<string, { attire: string; traditional: string }> = {
  Traditional: {
    attire: "Traditional attire, aso ebi, groom agbada & george/aso oke",
    traditional: "Introduction, engagement rites, bride price & souvenirs",
  },
  White: {
    attire: "Bridal gown, groom suit, aso ebi & accessories",
    traditional: "Family protocols, church items & souvenirs",
  },
  Both: {
    attire: "Traditional + white attire, aso ebi, gown & agbada",
    traditional: "Bride price, igba nkwu/idana, introduction & souvenirs",
  },
};

// Auto-generates the budget line items a Nigerian couple starts from.
export function seedBudgetItems(weddingType: string, totalBudget: number): SeedItem[] {
  const total = Number.isFinite(totalBudget) && totalBudget > 0 ? totalBudget : 0;
  const variant = TYPE_VARIANTS[weddingType] ?? TYPE_VARIANTS.Both;
  return SEED_BUCKETS.map((b) => {
    let description: string = b.label;
    if (b.category === "Attire & Aso Ebi") description = variant.attire;
    if (b.category === "Traditional items") description = variant.traditional;
    return {
      category: b.category,
      description,
      percent: b.percent,
      estimated: Math.round((total * b.percent) / 100),
    };
  });
}

// "Achieved: X / Y items (Z%)"
export function budgetAchieved(items: { achieved?: boolean | null }[]) {
  const total = items.length;
  const achieved = items.filter((i) => i.achieved).length;
  return { total, achieved, percent: total ? Math.round((achieved / total) * 100) : 0 };
}

export type PaymentState = "Unpaid" | "Deposit made" | "Fully cleared";

// Payment standing for a booking or a whole plan.
export function paymentState(agreedFee: number | string | null | undefined, amountReceived: number | string | null | undefined): PaymentState {
  const agreed = Number(agreedFee ?? 0);
  const received = Number(amountReceived ?? 0);
  if (!Number.isFinite(received) || received <= 0) return "Unpaid";
  if (agreed > 0 && received >= agreed) return "Fully cleared";
  return "Deposit made";
}
