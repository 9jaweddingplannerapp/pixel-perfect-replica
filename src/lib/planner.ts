// Shared vocabulary for the Event Planner onboarding journey. The category string is
// the one seeded in `vendor_categories` and checked throughout the app.
export const PLANNER_CATEGORY = "Event Planner";

export const PLANNER_PACKAGES = [
  "Full planning",
  "Partial planning",
  "Day-of coordination",
  "Traditional wedding coordination",
] as const;

// Common Nigerian banks, offered as suggestions. A vendor may type any bank name.
export const NG_BANKS = [
  "Access Bank",
  "Citibank Nigeria",
  "Ecobank Nigeria",
  "Fidelity Bank",
  "First Bank of Nigeria",
  "First City Monument Bank (FCMB)",
  "Globus Bank",
  "Guaranty Trust Bank (GTBank)",
  "Jaiz Bank",
  "Keystone Bank",
  "Kuda Bank",
  "Moniepoint MFB",
  "Opay",
  "PalmPay",
  "Parallex Bank",
  "Polaris Bank",
  "Providus Bank",
  "Stanbic IBTC Bank",
  "Standard Chartered",
  "Sterling Bank",
  "SunTrust Bank",
  "TAJBank",
  "Titan Trust Bank",
  "Union Bank",
  "United Bank for Africa (UBA)",
  "Unity Bank",
  "Wema Bank",
  "Zenith Bank",
] as const;

export function isPlanner(categories: string[] | null | undefined): boolean {
  return (categories ?? []).includes(PLANNER_CATEGORY);
}

export function validAccountNumber(value: string): boolean {
  return /^[0-9]{10}$/.test(value.trim());
}

// A payout account is usable only when all three parts are present and the number is
// a 10-digit NUBAN, matching the vendors_account_number_check constraint.
export function hasPayoutAccount(v: {
  bank_name?: string | null;
  account_number?: string | null;
  account_name?: string | null;
}): boolean {
  return !!v.bank_name && !!v.account_name && validAccountNumber(v.account_number ?? "");
}
