// Decides the order bags are shown in, depending on who is looking.
//
//   • The person who uploaded a bag sees their own bags FIRST (newest first),
//     so they can confirm it went up.
//   • Everyone else sees newly uploaded bags in the MIDDLE of the list —
//     not buried at the bottom, and not pushed above everything else.
//   • Bags that hold a paid/boosted spot at the top stay where they are.
//
// `list` must already be in its normal order. Nothing is added or removed.

export const NEW_BAG_DAYS = 14;

/**
 * @param {Array}  list
 * @param {object} opts
 * @param {string|null} opts.viewerId   id of the signed-in user (or null)
 * @param {(item) => string} opts.ownerOf    who uploaded the item
 * @param {(item) => string|number|Date} opts.createdOf  when it was uploaded
 * @param {(item) => boolean} [opts.isPinned]  true for items that must keep their top spot
 * @param {number} [opts.now]  current time in ms (for tests)
 */
export function arrangeForViewer(list, { viewerId, ownerOf, createdOf, isPinned = () => false, now = Date.now() }) {
  if (!Array.isArray(list) || list.length < 2) return list || [];
  const time = (item) => { const t = new Date(createdOf(item) || 0).getTime(); return Number.isFinite(t) ? t : 0; };
  const cutoff = now - NEW_BAG_DAYS * 24 * 60 * 60 * 1000;

  const mine = [], pinned = [], fresh = [], rest = [];
  for (const item of list) {
    if (viewerId && ownerOf(item) === viewerId) mine.push(item);
    else if (isPinned(item)) pinned.push(item);
    else if (time(item) >= cutoff) fresh.push(item);
    else rest.push(item);
  }

  mine.sort((a, b) => time(b) - time(a));
  fresh.sort((a, b) => time(b) - time(a));

  const middle = Math.ceil(rest.length / 2);
  return [...mine, ...pinned, ...rest.slice(0, middle), ...fresh, ...rest.slice(middle)];
}
