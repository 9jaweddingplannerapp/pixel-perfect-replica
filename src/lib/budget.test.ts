import { describe, it, expect } from "vitest";
import { budgetAchieved, budgetTotals, paymentState, seedBudgetItems } from "./budget";

describe("budgetTotals", () => {
  it("uses actual cost when entered, otherwise the estimate, for outstanding", () => {
    const t = budgetTotals([{ estimated: 500000, actual: 0, paid: 100000 }, { estimated: 200000, actual: 250000, paid: 250000 }], 2000000);
    expect(t.outstanding).toBe(400000);
    expect(t.paid).toBe(350000);
  });
  it("never shows negative outstanding on overpayment", () => {
    expect(budgetTotals([{ estimated: 100, actual: 100, paid: 150 }], 1000).outstanding).toBe(0);
  });
});

describe("seedBudgetItems", () => {
  const items = seedBudgetItems("Both", 15000000);
  const amount = (category: string) => items.find((i) => i.category === category)?.estimated;

  it("creates the eight Nigerian wedding buckets", () => {
    expect(items).toHaveLength(8);
    expect(items.map((i) => i.percent).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("splits a ₦15,000,000 budget by the documented percentages", () => {
    expect(amount("Catering")).toBe(4500000);
    expect(amount("Venue")).toBe(2250000);
    expect(amount("Attire & Aso Ebi")).toBe(2250000);
    expect(amount("Photography & Video")).toBe(1800000);
    expect(amount("Decor")).toBe(1500000);
    expect(amount("Entertainment")).toBe(1200000);
    expect(amount("Traditional items")).toBe(750000);
    expect(amount("Other")).toBe(750000);
    expect(items.reduce((s, i) => s + i.estimated, 0)).toBe(15000000);
  });

  it("varies the traditional and attire wording with the wedding type", () => {
    const white = seedBudgetItems("White", 1000000);
    const traditional = seedBudgetItems("Traditional", 1000000);
    expect(white.find((i) => i.category === "Attire & Aso Ebi")?.description).toContain("Bridal gown");
    expect(traditional.find((i) => i.category === "Traditional items")?.description).toContain("bride price");
  });

  it("returns zero-value rows when the budget is missing", () => {
    expect(seedBudgetItems("Traditional", Number.NaN).every((i) => i.estimated === 0)).toBe(true);
  });
});

describe("budgetAchieved", () => {
  it("counts checked items and rounds the percentage", () => {
    const p = budgetAchieved([{ achieved: true }, { achieved: false }, { achieved: true }]);
    expect(p).toEqual({ total: 3, achieved: 2, percent: 67 });
  });
  it("handles an empty budget", () => {
    expect(budgetAchieved([])).toEqual({ total: 0, achieved: 0, percent: 0 });
  });
});

describe("paymentState", () => {
  it("reports unpaid, deposit and fully cleared accounts", () => {
    expect(paymentState(500000, 0)).toBe("Unpaid");
    expect(paymentState(500000, 150000)).toBe("Deposit made");
    expect(paymentState(500000, 500000)).toBe("Fully cleared");
    expect(paymentState(500000, 600000)).toBe("Fully cleared");
  });
});
