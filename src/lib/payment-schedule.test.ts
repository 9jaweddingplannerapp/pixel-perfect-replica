import { describe, it, expect } from "vitest";
import { milestoneState, scheduleTotals, seedSchedule } from "./payment-schedule";

const TODAY = "2027-01-10";

describe("milestoneState", () => {
  it("marks a fully received milestone paid even when it is past due", () => {
    expect(milestoneState({ amount: 200000, paid: 200000, due_date: "2027-01-01" }, TODAY)).toBe("Paid");
  });

  it("marks an unpaid past milestone overdue", () => {
    expect(milestoneState({ amount: 200000, paid: 0, due_date: "2027-01-01" }, TODAY)).toBe("Overdue");
  });

  it("marks a part payment before the due date as part-paid", () => {
    expect(milestoneState({ amount: 200000, paid: 50000, due_date: "2027-02-01" }, TODAY)).toBe("Part-paid");
  });

  it("marks a future unpaid milestone due", () => {
    expect(milestoneState({ amount: 200000, paid: 0, due_date: "2027-02-01" }, TODAY)).toBe("Due");
    expect(milestoneState({ amount: 0, paid: 0, due_date: null }, TODAY)).toBe("Due");
  });
});

describe("scheduleTotals", () => {
  it("sums scheduled and received and never reports a negative balance", () => {
    const totals = scheduleTotals([
      { id: "a", label: "Deposit", kind: "deposit", amount: 500000, paid: 500000, due_date: "2027-01-01" },
      { id: "b", label: "Balance", kind: "balance", amount: "300000", paid: 0, due_date: "2027-02-01" },
    ]);
    expect(totals).toEqual({ scheduled: 800000, received: 500000, outstanding: 300000 });
  });

  it("is zero for an empty schedule", () => {
    expect(scheduleTotals([])).toEqual({ scheduled: 0, received: 0, outstanding: 0 });
  });
});

describe("seedSchedule", () => {
  it("splits the fee 50 / 30 / 20 with the progress payment two weeks before", () => {
    const drafts = seedSchedule(800000, "2027-03-20", TODAY);
    expect(drafts).toHaveLength(3);
    expect(drafts[0]).toMatchObject({ kind: "deposit", amount: 400000, due_date: TODAY, sort: 1 });
    expect(drafts[1]).toMatchObject({ kind: "milestone", amount: 240000, due_date: "2027-03-06", sort: 2 });
    expect(drafts[2]).toMatchObject({ kind: "balance", amount: 160000, due_date: "2027-03-20", sort: 3 });
  });

  it("never puts the progress payment in the past", () => {
    const drafts = seedSchedule(100000, "2027-01-20", TODAY);
    expect(drafts[1].due_date).toBe(TODAY);
  });

  it("always adds back up to the agreed fee, even when the fee is odd", () => {
    const drafts = seedSchedule(450001, null, TODAY);
    expect(drafts.reduce((sum, d) => sum + d.amount, 0)).toBe(450001);
    expect(drafts[1].due_date).toBeNull();
    expect(drafts[2].due_date).toBeNull();
  });

  it("handles a missing fee", () => {
    expect(seedSchedule(null, "2027-03-20", TODAY).map((d) => d.amount)).toEqual([0, 0, 0]);
  });
});
