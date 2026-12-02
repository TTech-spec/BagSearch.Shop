export function normalizeWhatsAppNumber(input) {
  const digits = String(input || '').replace(/\D/g, '');
  if (!digits) return '';

  // Common Nigeria formats:
  // 08138734530 (11 digits, local with leading 0) → 2348138734530
  if (digits.length === 11 && digits.startsWith('0')) return `234${digits.slice(1)}`;
  // 8138734530 (10 digits, local without leading 0) → 2348138734530
  if (digits.length === 10 && /^[789]/.test(digits)) return `234${digits}`;
  // 2348138734530 (13 digits, already international) → keep
  if (digits.length === 13 && digits.startsWith('234')) return digits;

  // If user already entered an international-style number, keep as-is.
  // (wa.me expects country code without '+')
  return digits;
}

export function buildWhatsAppUrl(number, message) {
  const normalized = normalizeWhatsAppNumber(number);
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message || '')}`;
}


/**
 * Count a buyer tapping "Chat on WhatsApp" for a product, so sellers can see
 * how many chats their bags bring in (shown on the pricing page).
 * Fire-and-forget: never blocks or breaks opening WhatsApp.
 */
export function trackWhatsAppClick(productId, source = 'product') {
  if (!productId) return;
  import('../services/api')
    .then(({ supabase }) => supabase.rpc('record_whatsapp_click', { p_product_id: String(productId), p_source: source }))
    .catch(() => {});
}
