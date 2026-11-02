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
