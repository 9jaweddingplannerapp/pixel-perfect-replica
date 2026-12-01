-- 0014_vendor_payout_privacy_blackouts
-- Two fixes that belong together because both touch vendor availability and money:
--
--   1. Payout details were columns on `vendors`, and `vendors` is readable by anon
--      for approved profiles. Any visitor could read every bank account. They move to
--      their own table whose RLS allows only the vendor owner, an admin, and a couple
--      or planner who actually has a booking with that vendor.
--   2. Vendors can block dates they are already booked for off-platform. A public
--      view exposes only (vendor_id, date) so search can hide them without leaking
--      the vendor's private note.

-- 1. Payout accounts ---------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.vendor_payout_accounts (
  vendor_id uuid PRIMARY KEY REFERENCES public.vendors(id) ON DELETE CASCADE,
  bank_name text NOT NULL,
  account_number text NOT NULL CHECK (account_number ~ '^[0-9]{10}$'),
  account_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendor_payout_accounts ENABLE ROW LEVEL SECURITY;

-- Anonymous visitors never see payout details, at any row.
REVOKE ALL ON public.vendor_payout_accounts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_payout_accounts TO authenticated;
GRANT ALL ON public.vendor_payout_accounts TO service_role;

DROP POLICY IF EXISTS "vendor reads own payout" ON public.vendor_payout_accounts;
CREATE POLICY "vendor reads own payout" ON public.vendor_payout_accounts FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_payout_accounts.vendor_id AND v.user_id = auth.uid()));

-- A couple, or the planner managing their plan, sees the account of a vendor they
-- have actually booked. Saving a vendor is not enough to reveal it.
DROP POLICY IF EXISTS "booked clients read payout" ON public.vendor_payout_accounts;
CREATE POLICY "booked clients read payout" ON public.vendor_payout_accounts FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.bookings b
  WHERE b.vendor_id = vendor_payout_accounts.vendor_id
    AND (b.client_id = auth.uid() OR public.owns_plan(b.plan_id))
));

DROP POLICY IF EXISTS "admin reads payouts" ON public.vendor_payout_accounts;
CREATE POLICY "admin reads payouts" ON public.vendor_payout_accounts FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "vendor writes payout" ON public.vendor_payout_accounts;
CREATE POLICY "vendor writes payout" ON public.vendor_payout_accounts FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_payout_accounts.vendor_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "vendor updates payout" ON public.vendor_payout_accounts;
CREATE POLICY "vendor updates payout" ON public.vendor_payout_accounts FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_payout_accounts.vendor_id AND v.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_payout_accounts.vendor_id AND v.user_id = auth.uid()));

DROP POLICY IF EXISTS "vendor deletes payout" ON public.vendor_payout_accounts;
CREATE POLICY "vendor deletes payout" ON public.vendor_payout_accounts FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_payout_accounts.vendor_id AND v.user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.vendor_payout_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS vendor_payout_touch ON public.vendor_payout_accounts;
CREATE TRIGGER vendor_payout_touch BEFORE INSERT OR UPDATE ON public.vendor_payout_accounts
FOR EACH ROW EXECUTE FUNCTION public.vendor_payout_touch();

-- Move any account already saved on the vendors row, then remove the public columns.
INSERT INTO public.vendor_payout_accounts (vendor_id, bank_name, account_number, account_name)
SELECT id, bank_name, account_number, account_name
FROM public.vendors
WHERE bank_name IS NOT NULL
  AND account_name IS NOT NULL
  AND account_number ~ '^[0-9]{10}$'
ON CONFLICT (vendor_id) DO NOTHING;

ALTER TABLE public.vendors DROP CONSTRAINT IF EXISTS vendors_account_number_check;
ALTER TABLE public.vendors
  DROP COLUMN IF EXISTS bank_name,
  DROP COLUMN IF EXISTS account_number,
  DROP COLUMN IF EXISTS account_name;

-- 2. Vendor blackout dates ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.vendor_unavailability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  date date NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, date)
);

CREATE INDEX IF NOT EXISTS idx_vendor_unavailability_date
  ON public.vendor_unavailability(date, vendor_id);

ALTER TABLE public.vendor_unavailability ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_unavailability FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_unavailability TO authenticated;
GRANT ALL ON public.vendor_unavailability TO service_role;

DROP POLICY IF EXISTS "vendor manages own blackouts" ON public.vendor_unavailability;
CREATE POLICY "vendor manages own blackouts" ON public.vendor_unavailability FOR ALL TO authenticated
USING (public.is_vendor_owner(vendor_id))
WITH CHECK (public.is_vendor_owner(vendor_id));

DROP POLICY IF EXISTS "admin reads blackouts" ON public.vendor_unavailability;
CREATE POLICY "admin reads blackouts" ON public.vendor_unavailability FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'system_admin'));

-- Public availability view: dates only, no reason, no owner. Views run with the
-- owner's rights, so this bypasses the row policies on purpose for these two columns.
DROP VIEW IF EXISTS public.vendor_busy_dates;
CREATE VIEW public.vendor_busy_dates AS
  SELECT vendor_id, date FROM public.vendor_unavailability;

GRANT SELECT ON public.vendor_busy_dates TO anon, authenticated;
