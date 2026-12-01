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
  it("splits the fee into a deposit today and a balance on the wedding date", () => {
    const [deposit, balance] = seedSchedule(800000, "2027-03-20", TODAY);
    expect(deposit).toMatchObject({ kind: "deposit", amount: 400000, due_date: TODAY, sort: 1 });
    expect(balance).toMatchObject({ kind: "balance", amount: 400000, due_date: "2027-03-20", sort: 2 });
  });

  it("always adds back up to the agreed fee, even when the fee is odd", () => {
    const [deposit, balance] = seedSchedule(450001, null, TODAY);
    expect(deposit.amount + balance.amount).toBe(450001);
    expect(balance.due_date).toBeNull();
  });

  it("handles a missing fee", () => {
    const drafts = seedSchedule(null, "2027-03-20", TODAY);
    expect(drafts.map((d) => d.amount)).toEqual([0, 0]);
  });
});
