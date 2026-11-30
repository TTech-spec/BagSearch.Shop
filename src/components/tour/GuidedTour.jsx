// Reusable first-visit tour: a spotlight glides between real parts of the page
// (found by CSS selector) while a tip card explains each one.
//
//   <GuidedTour id="post-bag" ready={pageIsLoaded} steps={[
//     { target: '[data-tour="photo"]', title: 'Add a photo', body: '…' },
//   ]} />
//
// Runs once per device per `id` (localStorage), can be skipped, works with the
// keyboard (← → Esc), and skips any step whose target isn't on the page.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion as Motion } from 'framer-motion';

const V = { ink: '#1C1410', ink2: '#54443A', muted: '#75625A', line: '#E7DCD1', accent: '#B4410E', accentSoft: '#F6E6DA', bg: '#FAF6F1' };
const font = "'Manrope',system-ui,-apple-system,sans-serif";
const spring = { type: 'spring', stiffness: 260, damping: 30 };
const PAD = 8;          // breathing room around the highlighted element
const GAP = 14;         // space between the highlight and the tip card
const CARD_W = 340;

const key = (id) => `bs-tour-done-${id}`;
const alreadyDone = (id) => { try { return localStorage.getItem(key(id)) === '1'; } catch { return false; } };
const markDone = (id) => { try { localStorage.setItem(key(id), '1'); } catch { /* private mode: shows again next visit */ } };
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const measure = (el) => {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
};

export default function GuidedTour({ id, steps, ready = true, startDelay = 900 }) {
  const [active, setActive] = useState(false);
  const [list, setList] = useState([]);     // steps whose target exists
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [view, setView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const elRef = useRef(null);
  const [cardEl, setCardEl] = useState(null);   // the tip card, so we know its height
  const [cardH, setCardH] = useState(210);

  useEffect(() => {
    if (!cardEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setCardH(cardEl.offsetHeight || 210));
    ro.observe(cardEl);
    return () => ro.disconnect();
  }, [cardEl]);

  // Start once the page has something to point at.
  useEffect(() => {
    if (!ready || active || alreadyDone(id)) return undefined;
    const t = setTimeout(() => {
      const found = steps.filter(s => measure(document.querySelector(s.target)));
      if (!found.length) return;
      setList(found); setIndex(0); setActive(true);
    }, startDelay);
    return () => clearTimeout(t);
  }, [ready, active, id, steps, startDelay]);

  const finish = useCallback(() => { markDone(id); setActive(false); setRect(null); }, [id]);
  const next = useCallback(() => { setIndex(i => { if (i >= list.length - 1) { finish(); return i; } return i + 1; }); }, [list.length, finish]);
  const back = useCallback(() => setIndex(i => Math.max(0, i - 1)), []);

  // Bring the current target into view, then follow it while the page settles.
  useLayoutEffect(() => {
    if (!active) return undefined;
    const step = list[index];
    const el = step && document.querySelector(step.target);
    elRef.current = el;
    if (!el) return undefined;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });

    let raf = 0;
    const until = performance.now() + 900;
    const follow = () => {
      setRect(measure(el));
      if (performance.now() < until) raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);

    const update = () => { setRect(measure(elRef.current)); setView({ w: window.innerWidth, h: window.innerHeight }); };
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update); };
  }, [active, index, list]);

  // Keyboard: → / Enter next, ← back, Esc skip.
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, next, back, finish]);

  const step = list[index];
  const show = active && step && rect;

  // Spotlight box (padded, kept on screen) and where the tip card goes.
  const box = rect && {
    x: Math.max(6, rect.x - PAD), y: Math.max(6, rect.y - PAD),
    w: Math.min(view.w - 12, rect.w + PAD * 2), h: rect.h + PAD * 2,
  };
  const cardW = Math.min(CARD_W, view.w - 24);
  // Put the tip under the highlight if it fits, else above it. If the highlight is too tall for
  // either (a whole bag card on a small phone), pin the tip to the bottom of the screen instead.
  const roomBelow = box ? view.h - (box.y + box.h) - GAP - 12 : 0;
  const roomAbove = box ? box.y - GAP - 12 : 0;
  const place = !box || roomBelow >= cardH ? 'below' : roomAbove >= cardH ? 'above' : 'pinned';
  const below = place === 'below';
  const cardY = !box ? 12 : below ? box.y + box.h + GAP : place === 'above' ? box.y - GAP - cardH : Math.max(12, view.h - cardH - 16);
  const cardX = box ? Math.min(view.w - cardW - 12, Math.max(12, box.x + box.w / 2 - cardW / 2)) : 12;
  const arrowX = box ? Math.min(cardW - 28, Math.max(28, box.x + box.w / 2 - cardX)) : cardW / 2;
  const last = index === list.length - 1;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {show && (
          <Motion.div key="tour" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
            style={{ position: 'fixed', inset: 0, zIndex: 9000, fontFamily: font }}>
            {/* Catches taps so the page underneath can't be used mid-tour */}
            <div onClick={next} style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />

            {/* Spotlight: a clear window with everything else dimmed */}
            <Motion.div aria-hidden="true"
              initial={false}
              animate={{ x: box.x, y: box.y, width: box.w, height: box.h, borderRadius: step.radius ?? 18 }}
              transition={spring}
              style={{ position: 'absolute', top: 0, left: 0, boxShadow: '0 0 0 9999px rgba(28,20,16,.62)', pointerEvents: 'none' }}>
              <Motion.span
                animate={{ boxShadow: ['0 0 0 0 rgba(255,255,255,.75)', '0 0 0 10px rgba(255,255,255,0)'] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', border: '2px solid rgba(255,255,255,.9)' }} />
            </Motion.div>

            {/* Tip card */}
            <Motion.div role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body"
              initial={false}
              animate={{ x: cardX, y: cardY }}
              transition={spring}
              style={{ position: 'absolute', top: 0, left: 0, width: cardW }}>
              <div ref={setCardEl}>
                <AnimatePresence mode="wait" initial={false}>
                  <Motion.div key={index}
                    initial={{ opacity: 0, y: below ? 10 : -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    style={{ position: 'relative', background: V.bg, color: V.ink, borderRadius: 22, padding: '18px 18px 14px', boxShadow: '0 20px 50px rgba(28,20,16,.35)' }}>
                    {place !== 'pinned' && <span aria-hidden="true" style={{ position: 'absolute', left: arrowX - 8, [below ? 'top' : 'bottom']: -7, width: 16, height: 16, background: V.bg, transform: 'rotate(45deg)', borderRadius: 3 }} />}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', color: V.accent }}>{step.eyebrow || `Step ${index + 1} of ${list.length}`}</span>
                      <button type="button" onClick={finish} style={{ minHeight: 32, padding: '0 6px', border: 0, background: 'transparent', font: `700 13px ${font}`, color: V.muted, cursor: 'pointer' }}>Skip tour</button>
                    </div>
                    <h2 id="tour-title" style={{ margin: '6px 0 6px', fontSize: 19, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.25 }}>{step.title}</h2>
                    <p id="tour-body" style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: V.ink2 }}>{step.body}</p>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 16 }}>
                      <div aria-hidden="true" style={{ display: 'flex', gap: 5 }}>
                        {list.map((s, n) => (
                          <Motion.span key={s.target} animate={{ width: n === index ? 20 : 7, backgroundColor: n === index ? V.accent : '#D9CBBB' }} transition={spring}
                            style={{ height: 7, borderRadius: 999 }} />
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {index > 0 && (
                          <Motion.button type="button" whileTap={{ scale: 0.95 }} onClick={back}
                            style={{ minHeight: 44, padding: '0 16px', borderRadius: 999, border: `1.5px solid ${V.line}`, background: '#fff', font: `800 14px ${font}`, color: V.ink, cursor: 'pointer' }}>Back</Motion.button>
                        )}
                        <Motion.button type="button" autoFocus whileTap={{ scale: 0.95 }} onClick={next}
                          style={{ minHeight: 44, padding: '0 20px', borderRadius: 999, border: 0, background: V.accent, color: '#fff', font: `800 14px ${font}`, cursor: 'pointer', boxShadow: '0 8px 20px rgba(180,65,14,.3)' }}>
                          {last ? 'Got it' : 'Next'}
                        </Motion.button>
                      </div>
                    </div>
                  </Motion.div>
                </AnimatePresence>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
