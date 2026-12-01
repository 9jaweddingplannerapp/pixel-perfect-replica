-- 0016_vendor_price_tier
-- Couples filter vendors by Budget / Moderate / Luxury. `price_range` is free text
-- ("₦150,000 – ₦400,000", "₦8,000 per plate", "10% of budget") and cannot be compared
-- reliably, so vendors can declare a tier. Search falls back to parsing price_range
-- for vendors who have not set one.

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS price_tier text;

ALTER TABLE public.vendors DROP CONSTRAINT IF EXISTS vendors_price_tier_check;
ALTER TABLE public.vendors ADD CONSTRAINT vendors_price_tier_check
  CHECK (price_tier IS NULL OR price_tier IN ('budget', 'moderate', 'luxury'));
