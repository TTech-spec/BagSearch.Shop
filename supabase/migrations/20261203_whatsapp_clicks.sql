-- ============================================================================
-- Count "Chat on WhatsApp" taps per product, so sellers can see how many
-- chats their bags bring in (pricing page: "Your shop this week").
-- Run once in the Supabase SQL editor (safe to re-run).
--
-- Clicks are written only through record_whatsapp_click(), which looks up the
-- product's seller itself, so nobody can add clicks to someone else's numbers
-- by choosing the seller. A seller can read only their own clicks.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.whatsapp_clicks (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id  text NOT NULL,
  seller_id   uuid NOT NULL,
  buyer_id    uuid,
  source      text,
  clicked_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_clicks_seller_time ON public.whatsapp_clicks (seller_id, clicked_at DESC);

ALTER TABLE public.whatsapp_clicks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_clicks_seller_read ON public.whatsapp_clicks;
CREATE POLICY whatsapp_clicks_seller_read ON public.whatsapp_clicks
  FOR SELECT USING (auth.uid() = seller_id);
-- No insert/update/delete policies: writes go through the function below.

CREATE OR REPLACE FUNCTION public.record_whatsapp_click(p_product_id text, p_source text DEFAULT 'product')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seller uuid;
BEGIN
  SELECT COALESCE(p.seller_id, p.user_id) INTO v_seller
  FROM public.products p WHERE p.id::text = p_product_id;
  IF v_seller IS NULL THEN RETURN; END IF;
  -- Sellers tapping their own button don't count.
  IF auth.uid() IS NOT NULL AND auth.uid() = v_seller THEN RETURN; END IF;
  -- Same person, same product: count at most once an hour (stops tap-spam).
  IF auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.whatsapp_clicks c
    WHERE c.buyer_id = auth.uid() AND c.product_id = p_product_id
      AND c.clicked_at > now() - interval '1 hour') THEN RETURN; END IF;
  INSERT INTO public.whatsapp_clicks (product_id, seller_id, buyer_id, source)
  VALUES (p_product_id, v_seller, auth.uid(), left(coalesce(p_source, 'product'), 30));
END;
$$;
GRANT EXECUTE ON FUNCTION public.record_whatsapp_click(text, text) TO anon, authenticated;
