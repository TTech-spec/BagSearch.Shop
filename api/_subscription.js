// Shared by api/flutterwave-webhook.js and api/verify-subscription.js.
// Files starting with "_" are not turned into routes by Vercel.
//
// A seller plan is only ever activated here, on the server, from a payment that
// Flutterwave itself confirms. The browser can't write seller_subscriptions.

export const PLAN_PRICES = { pro: 1000, premium: 5000 }; // ₦ per month — keep in sync with src/pricing.jsx

const REF_RE = /^BS-SUB-(pro|premium)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-\d+$/i;

/** Ask Flutterwave for the real status of a transaction. Returns its data, or null if not a successful payment. */
export async function verifyWithFlutterwave(transactionId, secretKey) {
  const r = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: { Authorization: `Bearer ${secretKey}` },
  });
  const body = await r.json().catch(() => ({}));
  return body?.status === 'success' && body?.data?.status === 'successful' ? body.data : null;
}

/**
 * Activate (or extend) a plan from a verified Flutterwave transaction.
 * Returns { ok, plan, userId, expiresAt, duplicate } or { ok:false, reason }.
 */
export async function activateFromTransaction(supabase, tx) {
  const txRef = tx?.tx_ref || '';
  const m = txRef.match(REF_RE);
  if (!m) return { ok: false, reason: 'not a subscription payment' };
  const plan = m[1].toLowerCase();
  const userId = m[2].toLowerCase();

  // The price is checked here: a payment for less than the plan costs never activates it.
  if ((tx.currency || 'NGN') !== 'NGN' || Number(tx.amount) < PLAN_PRICES[plan]) {
    return { ok: false, reason: 'amount does not match the plan' };
  }

  const { data: current, error: readErr } = await supabase.from('seller_subscriptions')
    .select('plan, expires_at, flutterwave_tx_ref').eq('user_id', userId).maybeSingle();
  if (readErr) throw readErr;
  if (current?.flutterwave_tx_ref === txRef) {
    return { ok: true, duplicate: true, plan, userId, expiresAt: current.expires_at }; // already applied
  }

  // Renewing the same plan early adds a month on top of the time already paid for.
  const now = new Date();
  const stillRunning = current?.expires_at && new Date(current.expires_at) > now && current.plan === plan;
  const expiresAt = stillRunning ? new Date(current.expires_at) : new Date(now);
  expiresAt.setMonth(expiresAt.getMonth() + 1);

  const { error: subErr } = await supabase.from('seller_subscriptions').upsert({
    user_id: userId,
    plan,
    status: 'active',
    flutterwave_tx_ref: txRef,
    flutterwave_tx_id: String(tx.id),
    amount: tx.amount,
    started_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    updated_at: now.toISOString(),
  }, { onConflict: 'user_id' });
  if (subErr) throw subErr;

  const { error: payErr } = await supabase.from('payments').upsert({
    user_id: userId,
    payment_type: 'subscription',
    plan,
    amount: tx.amount,
    flutterwave_tx_ref: txRef,
    flutterwave_tx_id: String(tx.id),
    flutterwave_status: 'successful',
  }, { onConflict: 'flutterwave_tx_ref', ignoreDuplicates: true });
  if (payErr) console.warn('Payment record not saved (plan is still active):', payErr.message);

  return { ok: true, plan, userId, expiresAt: expiresAt.toISOString() };
}
