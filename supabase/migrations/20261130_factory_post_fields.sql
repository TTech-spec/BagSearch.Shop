-- ============================================================================
-- Factory Direct: description, WhatsApp number, and optional price.
-- Run once in the Supabase SQL editor. Safe to run again.
-- ============================================================================

ALTER TABLE public.factory_products ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.factory_products ADD COLUMN IF NOT EXISTS whatsapp text;

-- Price is now optional: an empty price shows "Ask for price" to buyers.
ALTER TABLE public.factory_products ALTER COLUMN price_usd DROP NOT NULL;
