// Shared by api/flutterwave-webhook.js and api/verify-subscription.js.
// Files starting with "_" are not turned into routes by Vercel.
//
// A seller plan is only ever activated here, on the server, from a payment that
// Flutterwave itself confirms. The browser can't write seller_subscriptions.

// ₦ per term — keep in sync with src/pricing.jsx (PRICES).
// m1 = 1 month, m3 = 3 months, m12 = 1 year, w1 = 1 week (a cheap Pro trial / boost).
export const PLAN_PRICES = {
  pro: { m1: 1000, m3: 2700, m12: 10000, w1: 400 },
  premium: { m1: 5000, m3: 13500, m12: 50000 },
};

// BS-SUB-<plan>[_<term>]-<user uuid>-<timestamp>. No term = 1 month (older payments).
const REF_RE = /^BS-SUB-(pro|premium)(?:_(m1|m3|m12|w1))?-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-\d+$/i;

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
  const term = (m[2] || 'm1').toLowerCase();
  const userId = m[3].toLowerCase();
  const price = PLAN_PRICES[plan][term];
  if (!price) return { ok: false, reason: 'not a subscription payment' };

  // The price is checked here: a payment for less than the plan costs never activates it.
  if ((tx.currency || 'NGN') !== 'NGN' || Number(tx.amount) < price) {
    return { ok: false, reason: 'amount does not match the plan' };
  }

  const { data: current, error: readErr } = await supabase.from('seller_subscriptions')
    .select('plan, expires_at, flutterwave_tx_ref').eq('user_id', userId).maybeSingle();
  if (readErr) throw readErr;
  if (current?.flutterwave_tx_ref === txRef) {
    return { ok: true, duplicate: true, plan, userId, expiresAt: current.expires_at }; // already applied
  }

  // Renewing the same plan early adds the new time on top of the time already paid for.
  const now = new Date();
  const stillRunning = current?.expires_at && new Date(current.expires_at) > now && current.plan === plan;
  const expiresAt = stillRunning ? new Date(current.expires_at) : new Date(now);
  if (term === 'w1') expiresAt.setDate(expiresAt.getDate() + 7);
  else expiresAt.setMonth(expiresAt.getMonth() + Number(term.slice(1)));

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

  return { ok: true, plan, term, userId, expiresAt: expiresAt.toISOString() };
}
