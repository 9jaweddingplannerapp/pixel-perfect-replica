/**
 * Vendor phone numbers live in `vendor_contacts`, not on the `vendors` row. Row-level
 * security decides who may read them: the vendor's owner, platform admins, and the
 * couple or planner who actually has a booking with that vendor. Anything else — a
 * signed-out visitor, or a couple who merely saved the vendor — gets no row, so the
 * embed comes back `null` and the UI prints "No phone on file".
 *
 * Supabase embeds the row as an array when the relationship is not detected as
 * one-to-one, so both shapes are accepted here.
 */
export type VendorContactFields = {
  phone?: string | null;
  vendor_contacts?: { phone?: string | null } | { phone?: string | null }[] | null;
};

/** Select fragment for any query that may be allowed to print the number. */
export const VENDOR_CONTACT_SELECT = "vendor_contacts(phone)";

/**
 * A number the vendor typed by hand: optional +, then digits with spaces, dashes or
 * brackets. An empty value is allowed, because clearing the number is a choice too.
 */
export function isPlausiblePhone(value: string): boolean {
  const phone = value.trim();
  if (!phone) return true;
  if (!/^\+?[\d\s()-]+$/.test(phone)) return false;
  return (phone.match(/\d/g)?.length ?? 0) >= 7;
}

export function vendorPhone(vendor: VendorContactFields | null | undefined): string | null {
  const embedded = vendor?.vendor_contacts;
  const row = Array.isArray(embedded) ? embedded[0] : embedded;
  const fromContact = row?.phone?.trim();
  if (fromContact) return fromContact;
  // Rows read directly from vendor_contacts (owner or admin views) pass `phone`.
  const direct = vendor?.phone?.trim();
  return direct || null;
}
