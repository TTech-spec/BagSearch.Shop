import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { AuthContext } from './context/AuthContext';
import { supabase } from './services/api';
import { useSEO } from './hooks/useSEO';
import GuidedTour from './components/tour/GuidedTour.jsx';

// Factory side of Factory Direct: post a bag, with a live preview of the card
// buyers will see ("design B"). Inserts into factory_products as 'pending';
// BagSearch approves it before buyers see it.
// Needs supabase/migrations/20261130_factory_post_fields.sql (description, whatsapp, optional price).
const V = { bg: '#FAF6F1', ink: '#1C1410', ink2: '#54443A', muted: '#75625A', line: '#E7DCD1', lineStrong: '#D9CBBB', accent: '#B4410E', accentSoft: '#F6E6DA', green: '#1D7044', greenSoft: '#E3F1E8', red: '#9B2C1A', redSoft: '#FBE4DE' };
const font = "'Manrope',system-ui,-apple-system,sans-serif";
const CATS = ['Handbags', 'Totes', 'Backpacks', 'Travel', 'Wholesale'];
const CODES = [['+86', 'China'], ['+234', 'Nigeria'], ['+852', 'Hong Kong'], ['+90', 'Turkey'], ['+91', 'India'], ['+971', 'UAE'], ['+44', 'UK'], ['+1', 'USA']];
const DESC_MAX = 300;

// First-visit tour of this page (components/tour/GuidedTour.jsx).
const TOUR = [
  { target: '[data-tour="fp-preview"]', radius: 28, eyebrow: 'Welcome', title: 'This is your bag, as buyers see it', body: 'The card on the right updates while you fill in the form below, so you always know how your post will look.' },
  { target: '[data-tour="fp-photo"]', radius: 18, title: 'Start with a clear photo', body: 'Bags with a bright, sharp photo get far more messages. Tap here to choose one from your phone.' },
  { target: '[data-tour="fp-name"]', radius: 18, title: 'Give it a short name', body: 'Use the words buyers search for, like "leather tote" or "travel duffel".' },
  { target: '[data-tour="fp-desc"]', radius: 18, title: 'Describe it', body: 'Material, size and colours. This is optional, but it answers questions before buyers have to ask.' },
  { target: '[data-tour="fp-price"]', radius: 18, title: 'Price is up to you', body: 'Add your factory price, or leave it empty and buyers will see "Ask for price". The minimum order is required.' },
  { target: '[data-tour="fp-wa"]', radius: 18, title: 'Your WhatsApp number', body: 'Buyers tap the green button on your bag and message you here, so check the number is right.' },
  { target: '[data-tour="fp-publish"]', radius: 999, eyebrow: 'Last step', title: 'Publish when you are ready', body: 'BagSearch checks each post before buyers see it. You will find it at the top of Factory Direct while it is in review.' },
];

const field = { width: '100%', boxSizing: 'border-box', minHeight: 50, padding: '0 14px', borderRadius: 14, border: `1.5px solid ${V.line}`, background: '#fff', font: `600 15px ${font}`, color: V.ink, outline: 'none' };
const label = { display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13, fontWeight: 700, color: V.ink2 };
const optional = <span style={{ fontWeight: 600, color: V.muted }}> (optional)</span>;

const WaIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.3-4.3A9 9 0 1 1 21 12Z" /></svg>
);

/** Split a saved phone like "+8618166456218" into a country code we list and the rest. */
function splitPhone(phone) {
  const p = String(phone || '').replace(/[^\d+]/g, '');
  const hit = CODES.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => p.startsWith(c));
  return hit ? { code: hit, number: p.slice(hit.length) } : { code: '+86', number: p.replace(/^\+/, '') };
}

export default function FactoryPost() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const start = useMemo(() => splitPhone(user?.user_metadata?.phone), [user]);
  const [f, setF] = useState({ name: '', description: '', category: 'Handbags', price: '', moq: '10', lead: '', code: start.code, whatsapp: start.number, custom_logo: true, samples: true, single_pieces: false });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (k) => (e) => setF(s => ({ ...s, [k]: e?.target ? e.target.value : e }));

  useSEO({ title: 'Post a bag | Factory Direct', description: 'Post a bag to BagSearch Factory Direct.', noindex: true });

  // Preview of the chosen photo (and clean it up when it changes).
  const photoUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  if (!user) { navigate('/login'); return null; }
  if (user.user_metadata?.role !== 'factory') {
    return (
      <Shell>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: '40px 0 8px' }}>Factory accounts only</h1>
        <p style={{ color: V.muted, lineHeight: 1.6 }}>Posting in Factory Direct is for verified bag factories. Contact BagSearch to get your factory verified.</p>
        <button onClick={() => navigate('/contact')} style={{ ...btn(true), marginTop: 16 }}>Contact us</button>
      </Shell>
    );
  }

  const waDigits = f.whatsapp.replace(/\D/g, '');
  const problems = {
    name: f.name.trim().length < 3 ? 'Add a name (at least 3 letters).' : '',
    moq: !(Number(f.moq) > 0) ? 'Enter the smallest order, e.g. 10.' : '',
    whatsapp: waDigits.length < 7 ? 'Enter your WhatsApp number.' : '',
    price: f.price !== '' && !(Number(f.price) > 0) ? 'Enter a price above 0, or leave it empty.' : '',
  };
  const valid = !Object.values(problems).some(Boolean);
  const show = (k) => (tried ? problems[k] : '');

  const publish = async () => {
    setTried(true);
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try {
      let image_url = null;
      if (file) {
        const path = `${user.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '')}`;
        const { error: upErr } = await supabase.storage.from('factory-images').upload(path, file, { contentType: file.type });
        if (upErr) throw upErr;
        image_url = supabase.storage.from('factory-images').getPublicUrl(path).data.publicUrl;
      }
      const meta = user.user_metadata || {};
      const { error: insErr } = await supabase.from('factory_products').insert({
        factory_id: user.id, factory_name: meta.business_name || meta.full_name || 'Factory', factory_city: meta.city || null,
        name: f.name.trim(), description: f.description.trim() || null, category: f.category, image_url,
        price_usd: f.price === '' ? null : Number(f.price), moq: Number(f.moq),
        lead_time_days: f.lead ? Number(f.lead) : null, whatsapp: `${f.code}${waDigits}`,
        custom_logo: f.custom_logo, samples: f.samples, single_pieces: f.single_pieces,
      });
      if (insErr) throw insErr;
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      console.error('[FactoryPost]', e);
      setError('Could not post this bag. Check your connection and try again.');
    } finally { setBusy(false); }
  };

  const reset = () => { setF(s => ({ ...s, name: '', description: '', price: '' })); setFile(null); setTried(false); setDone(false); };

  if (done) {
    return (
      <Shell>
        <div style={{ textAlign: 'center', padding: '70px 0 40px' }}>
          <Motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            style={{ width: 88, height: 88, margin: '0 auto', borderRadius: 999, background: V.greenSoft, color: V.green, display: 'grid', placeItems: 'center' }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><Motion.path d="m5 12 5 5L20 7" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.2, duration: 0.4 }} /></svg>
          </Motion.div>
          <h1 style={{ margin: '18px 0 6px', fontSize: 24, fontWeight: 800 }}>Sent for review</h1>
          <p style={{ margin: '0 auto', maxWidth: 300, color: V.muted, lineHeight: 1.6 }}>BagSearch checks new posts before buyers see them. You can see it at the top of Factory Direct while it's in review.</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 22, flexWrap: 'wrap' }}>
            <button onClick={reset} style={btn(false)}>Post another</button>
            <button onClick={() => navigate('/factory')} style={btn(true)}>View Factory Direct</button>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <div style={{ minHeight: '100dvh', background: V.bg, color: V.ink, fontFamily: font }}>
      {/* ── Live preview: the card buyers will see ── */}
      {/* Pinned while you scroll, except on short screens (e.g. keyboard open) where it would crowd the form. */}
      <style>{`.fp-preview{position:sticky;top:0}@media (max-height:600px){.fp-preview{position:static}}`}</style>
      <div className="fp-preview" data-tour="fp-preview" style={{ zIndex: 5, background: V.ink, color: '#EDE3D8', borderRadius: '0 0 28px 28px' }}>
        <div style={{ maxWidth: 520, margin: '0 auto', padding: '16px 18px 18px', display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#BFAE9F' }}>Post a bag</div>
            <h1 style={{ margin: '6px 0 6px', fontSize: 20, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>This is what buyers will see</h1>
            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: '#BFAE9F' }}>It updates as you type.</div>
          </div>
          <Motion.div aria-label="Preview of your bag" animate={{ y: [0, -5, 0], rotate: [-2, -1, -2] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            style={{ flex: 'none', width: 148, background: '#fff', borderRadius: 16, overflow: 'hidden', color: V.ink, boxShadow: '0 14px 30px rgba(0,0,0,.35)' }}>
            <div style={{ position: 'relative', height: 100, background: '#F2E3D3', display: 'grid', placeItems: 'center' }}>
              {photoUrl
                ? <img src={photoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke={V.ink2} strokeWidth="1.4" aria-hidden="true"><path d="M6 8h12l1 12H5L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>}
              <span style={{ position: 'absolute', top: 7, left: 7, fontSize: 8, fontWeight: 800, padding: '3px 6px', borderRadius: 999, background: '#fff', color: V.green }}>VERIFIED</span>
            </div>
            <div style={{ padding: 9, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{f.name.trim() || 'Your bag name'}</span>
              {f.description.trim() && <span style={{ fontSize: 9.5, lineHeight: 1.35, color: V.muted, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{f.description.trim()}</span>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: Number(f.price) > 0 ? 14 : 11, fontWeight: 800, color: V.accent }}>{Number(f.price) > 0 ? `$${Number(f.price).toFixed(2)}` : 'Ask for price'}</span>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: V.ink2, whiteSpace: 'nowrap' }}>MOQ {f.moq || '—'}</span>
              </div>
              <span style={{ marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 26, borderRadius: 999, background: waDigits.length >= 7 ? V.green : '#BFAE9F', color: '#fff', fontSize: 10, fontWeight: 800, transition: 'background .3s' }}>
                <WaIcon size={11} />{waDigits.length >= 7 ? 'Chat on WhatsApp' : 'Add WhatsApp'}
              </span>
            </div>
          </Motion.div>
        </div>
      </div>

      {/* ── Form ── */}
      <main style={{ maxWidth: 520, margin: '0 auto', padding: '18px 18px 150px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label data-tour="fp-photo" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '0 14px', borderRadius: 14, border: `2px dashed ${V.lineStrong}`, background: '#fff', cursor: 'pointer', font: `800 14px ${font}`, color: V.ink }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={V.ink2} strokeWidth="1.8" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z" /><circle cx="12" cy="13" r="4" /></svg>
          {file ? 'Change photo' : 'Add a photo'}
          <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 600, color: V.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 150 }}>{file ? file.name : 'JPG or PNG'}</span>
          <input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] || null)} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
        </label>

        <label data-tour="fp-name" style={label}>Bag name
          <input style={field} value={f.name} onChange={set('name')} placeholder="e.g. Structured leather tote" aria-invalid={!!show('name')} />
          <Problem text={show('name')} />
        </label>

        <label data-tour="fp-desc" style={label}>
          <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Description{optional}</span><span style={{ fontWeight: 600, color: f.description.length >= DESC_MAX ? V.red : V.muted }}>{f.description.length}/{DESC_MAX}</span></span>
          <textarea value={f.description} maxLength={DESC_MAX} rows={3} onChange={set('description')} placeholder="Material, size, colours, what makes it special…" style={{ ...field, padding: '12px 14px', lineHeight: 1.5, resize: 'vertical' }} />
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: V.ink2 }}>Category</span>
          <div role="radiogroup" aria-label="Category" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {CATS.map(c => (
              <button key={c} type="button" role="radio" aria-checked={f.category === c} onClick={() => set('category')(c)}
                style={{ minHeight: 40, padding: '0 15px', borderRadius: 999, cursor: 'pointer', font: `700 13px ${font}`, transition: 'background .2s, color .2s', background: f.category === c ? V.ink : '#fff', color: f.category === c ? '#fff' : V.ink2, border: `1.5px solid ${f.category === c ? V.ink : V.line}` }}>{c}</button>
            ))}
          </div>
        </div>

        <div data-tour="fp-price" style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10, alignItems: 'start' }}>
          <label style={label}><span>Price (USD){optional}</span>
            <input style={field} inputMode="decimal" value={f.price} onChange={e => set('price')(e.target.value.replace(/[^\d.]/g, ''))} placeholder="Leave empty to hide" aria-invalid={!!show('price')} />
            <Problem text={show('price')} />
          </label>
          <label style={label}>Minimum order
            <input style={field} inputMode="numeric" value={f.moq} onChange={e => set('moq')(e.target.value.replace(/\D/g, ''))} aria-invalid={!!show('moq')} />
            <Problem text={show('moq')} />
          </label>
        </div>

        <label data-tour="fp-wa" style={label}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: V.green }}><WaIcon />WhatsApp number</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <select aria-label="Country code" value={f.code} onChange={set('code')} style={{ ...field, width: 104, flex: 'none', padding: '0 8px', cursor: 'pointer' }}>
              {CODES.map(([c, n]) => <option key={c} value={c} title={n}>{c}</option>)}
            </select>
            <input style={field} inputMode="tel" autoComplete="tel-national" value={f.whatsapp} onChange={e => set('whatsapp')(e.target.value.replace(/[^\d\s]/g, ''))} placeholder="181 6645 6218" aria-invalid={!!show('whatsapp')} />
          </span>
          <Problem text={show('whatsapp')} />
          <span style={{ fontWeight: 600, fontSize: 12, color: V.muted }}>Buyers message you here from the green button on your bag.</span>
        </label>

        <details style={{ borderRadius: 14, border: `1px solid ${V.line}`, background: '#fff', padding: '0 14px' }}>
          <summary style={{ minHeight: 50, display: 'flex', alignItems: 'center', cursor: 'pointer', font: `800 14px ${font}`, color: V.ink }}>More options</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 0 14px' }}>
            <label style={label}><span>Days to make an order{optional}</span>
              <input style={field} inputMode="numeric" value={f.lead} onChange={e => set('lead')(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 15" />
            </label>
            {[['custom_logo', 'Custom logo for buyers'], ['samples', 'Send a sample first'], ['single_pieces', 'Sell single pieces']].map(([k, t]) => (
              <button key={k} type="button" role="switch" aria-checked={f[k]} onClick={() => setF(s => ({ ...s, [k]: !s[k] }))}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44, padding: 0, border: 0, background: 'transparent', cursor: 'pointer', font: `700 14px ${font}`, color: V.ink, textAlign: 'left' }}>
                {t}
                <span style={{ flex: 'none', width: 46, height: 28, borderRadius: 999, padding: 3, boxSizing: 'border-box', background: f[k] ? V.accent : V.lineStrong, display: 'flex', justifyContent: f[k] ? 'flex-end' : 'flex-start', transition: 'background .2s' }}>
                  <Motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} style={{ width: 22, height: 22, borderRadius: 999, background: '#fff' }} />
                </span>
              </button>
            ))}
          </div>
        </details>

        <AnimatePresence>
          {error && <Motion.p role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ margin: 0, padding: '12px 16px', borderRadius: 14, background: V.redSoft, color: V.red, fontSize: 13.5, fontWeight: 600 }}>{error}</Motion.p>}
        </AnimatePresence>

        <Motion.button type="button" whileTap={!busy ? { scale: 0.98 } : undefined} disabled={busy} onClick={publish} data-tour="fp-publish" style={{ ...btn(true), minHeight: 56, fontSize: 16, opacity: busy ? 0.7 : 1 }}>
          {busy ? 'Posting…' : 'Publish bag'}
        </Motion.button>
        <p style={{ margin: 0, textAlign: 'center', fontSize: 12, color: V.muted }}>BagSearch checks every post before buyers see it.</p>
      </main>
      <GuidedTour id="post-bag" steps={TOUR} />
    </div>
  );
}

function Problem({ text }) {
  if (!text) return null;
  return <span role="alert" style={{ fontSize: 12, fontWeight: 700, color: V.red }}>{text}</span>;
}

function Shell({ children }) {
  return <div style={{ minHeight: '100dvh', background: V.bg, color: V.ink, fontFamily: font }}><main style={{ maxWidth: 520, margin: '0 auto', padding: '16px 20px 130px' }}>{children}</main></div>;
}

function btn(primary) {
  return { minHeight: 50, padding: '0 22px', borderRadius: 999, font: `800 14px ${font}`, cursor: 'pointer', border: primary ? 0 : `1px solid ${V.line}`, background: primary ? V.accent : '#fff', color: primary ? '#fff' : V.ink, boxShadow: primary ? '0 8px 22px rgba(180,65,14,.26)' : 'none' };
}
