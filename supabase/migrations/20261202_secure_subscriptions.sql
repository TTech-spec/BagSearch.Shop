-- ============================================================================
-- Secure seller subscriptions. Run once in the Supabase SQL editor (safe to re-run).
--
-- 1. Sellers could write their own seller_subscriptions row from the browser,
--    i.e. give themselves Premium without paying. Only the server (service
--    role, used by api/verify-subscription.js and the Flutterwave webhook) may
--    write it now. Sellers can still READ their own plan.
-- 2. The same for subscription rows in `payments`.
-- 3. Visitors couldn't see which sellers are on Pro/Premium (they could only
--    read their own row), so Search Boost didn't work for anyone else.
--    active_seller_boosts() exposes just "seller id + plan" for active plans.
-- 4. payments.flutterwave_tx_ref becomes unique so the webhook's upsert works
--    and a retried webhook can't record a payment twice.
-- ============================================================================

DROP POLICY IF EXISTS seller_subs_insert ON public.seller_subscriptions;
DROP POLICY IF EXISTS seller_subs_update ON public.seller_subscriptions;

-- Buyers' own product-purchase records may still be inserted from the browser
-- (cart checkout does this), but nobody can insert a subscription payment.
DROP POLICY IF EXISTS payments_insert ON public.payments;
CREATE POLICY payments_insert ON public.payments
  FOR INSERT WITH CHECK (auth.uid() = user_id AND payment_type = 'product_purchase');

-- Who is boosted right now (no amounts, refs or dates exposed).
CREATE OR REPLACE FUNCTION public.active_seller_boosts()
RETURNS TABLE (user_id uuid, plan text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.user_id, s.plan
  FROM public.seller_subscriptions s
  WHERE s.status = 'active'
    AND s.plan IN ('pro', 'premium')
    AND (s.expires_at IS NULL OR s.expires_at > now());
$$;
GRANT EXECUTE ON FUNCTION public.active_seller_boosts() TO anon, authenticated;

-- Unique payment reference (keeps the newest row if duplicates already exist).
DELETE FROM public.payments a
  USING public.payments b
  WHERE a.flutterwave_tx_ref = b.flutterwave_tx_ref
    AND a.created_at < b.created_at;
CREATE UNIQUE INDEX IF NOT EXISTS payments_tx_ref_unique ON public.payments (flutterwave_tx_ref);

-- Anyone who gave themselves a plan without a verified payment can be found with:
--   SELECT s.user_id, s.plan, s.expires_at FROM seller_subscriptions s
--   WHERE s.plan <> 'free' AND NOT EXISTS (
--     SELECT 1 FROM payments p WHERE p.flutterwave_tx_ref = s.flutterwave_tx_ref AND p.flutterwave_status = 'successful');
