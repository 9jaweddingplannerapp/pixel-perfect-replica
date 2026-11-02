import { describe, it, expect } from "vitest";
import { budgetTotals } from "./budget";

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
