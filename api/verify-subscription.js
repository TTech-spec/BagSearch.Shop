/**
 * POST /api/verify-subscription   body: { transaction_id }
 *
 * Called by the pricing page right after Flutterwave checkout. Confirms the
 * payment with Flutterwave and activates the plan, so it works straight away
 * even before (or without) the webhook. Safe to call more than once.
 *
 * Env: FLUTTERWAVE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from '@supabase/supabase-js';
import { activateFromTransaction, verifyWithFlutterwave } from './_subscription.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const SECRET_KEY = process.env.FLUTTERWAVE_SECRET_KEY;
  const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!SECRET_KEY || !SUPABASE_URL || !SUPABASE_KEY) {
    console.error('verify-subscription: missing env vars');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const transactionId = String(req.body?.transaction_id || '').trim();
  if (!/^\d{1,20}$/.test(transactionId)) return res.status(400).json({ error: 'Invalid transaction id' });

  try {
    const tx = await verifyWithFlutterwave(transactionId, SECRET_KEY);
    if (!tx) return res.status(402).json({ ok: false, reason: 'Payment not confirmed by Flutterwave' });

    const result = await activateFromTransaction(createClient(SUPABASE_URL, SUPABASE_KEY), tx);
    if (!result.ok) return res.status(400).json(result);
    return res.status(200).json({ ok: true, plan: result.plan, expiresAt: result.expiresAt });
  } catch (err) {
    console.error('verify-subscription error:', err);
    return res.status(500).json({ error: 'Could not activate the plan. It will activate automatically shortly.' });
  }
}
