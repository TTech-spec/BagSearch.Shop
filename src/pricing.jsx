import { useState, useContext, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import LinearProgress from '@mui/material/LinearProgress';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import Skeleton from '@mui/material/Skeleton';
import { ChevronDown, Eye, ShoppingBag, MessageCircle, Rocket, Check, BadgeCheck, Zap, ArrowLeft } from 'lucide-react';
import { AuthContext } from './context/AuthContext';
import LogoIcon from './components/Logo.jsx';
import { useSEO } from './hooks/useSEO';
import { payForSubscription } from './components/FlutterwavePayment';
import { supabase } from './services/api';
import { Card } from './components/ui/card.jsx';
import { Badge } from './components/ui/badge.jsx';
import { ShimmerButton } from './components/ui/shimmer-button.jsx';
import CountUp from './components/ui/CountUp.jsx';

const C = {
  primary: '#c84b11', primaryLight: '#f97316', primaryBg: '#fde8d8',
  text: '#1a0a00', textMid: '#5c3317', textMuted: '#9a6348',
  border: '#f0d9cc', purple: '#7c3aed',
};

// ₦ per term. Must match PLAN_PRICES in api/_subscription.js (the server checks the amount).
const PRICES = {
  pro: { m1: 1000, m3: 2700, m12: 10000, w1: 400 },
  premium: { m1: 5000, m3: 13500, m12: 50000 },
};
const TERMS = [
  { id: 'm1', label: 'Monthly', unit: '/month', note: null },
  { id: 'm3', label: '3 months', unit: '/3 months', note: 'Save 10%' },
  { id: 'm12', label: 'Yearly', unit: '/year', note: '2 months free' },
];
const FREE_LISTINGS = 5;

const PLANS = {
  pro: { name: 'Pro', color: C.primary, gradient: `linear-gradient(135deg, ${C.primary}, ${C.primaryLight})`,
    perks: ['Unlimited bags and videos', 'Search Boost: show up higher', 'Verified seller badge', 'Basic analytics'] },
  premium: { name: 'Premium', color: C.purple, gradient: `linear-gradient(135deg, ${C.purple}, #a855f7)`,
    perks: ['Everything in Pro', 'Top of search and the home page', 'Featured seller badge', 'Full analytics and priority support'] },
};

const muiTheme = createTheme({
  palette: { primary: { main: C.primary } },
  shape: { borderRadius: 12 },
  typography: { fontFamily: "'Plus Jakarta Sans','Outfit',system-ui,-apple-system,sans-serif" },
});

const naira = (n) => `₦${n.toLocaleString()}`;
const DAY = 864e5;

/** The seller's last 7 days: views per day, bags listed, current plan. */
function useWeek(userId) {
  const [s, setS] = useState({ loading: !!userId, views: [], bags: 0, chats: null, plan: 'free', expiresAt: null });
  useEffect(() => {
    if (!userId) return;
    let off = false;
    (async () => {
      const since = new Date(Date.now() - 7 * DAY);
      since.setHours(0, 0, 0, 0);
      const [{ data: products }, { data: sub }, chatsRes] = await Promise.all([
        supabase.from('products').select('id').or(`user_id.eq.${userId},seller_id.eq.${userId}`),
        supabase.from('seller_subscriptions').select('plan,status,expires_at').eq('user_id', userId).maybeSingle(),
        supabase.from('whatsapp_clicks').select('id', { count: 'exact', head: true }).eq('seller_id', userId).gte('clicked_at', since.toISOString()),
      ]);
      // null = not countable yet (table not created), shown as "—"
      const chats = chatsRes.error ? null : chatsRes.count ?? 0;
      const ids = (products || []).map((p) => p.id);
      const { data: views } = ids.length
        ? await supabase.from('product_views').select('viewed_at').in('product_id', ids).gte('viewed_at', since.toISOString()).limit(20000)
        : { data: [] };
      const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(since.getTime() + (i + 1) * DAY);
        return { label: d.toLocaleDateString('en-NG', { weekday: 'short' }), start: d.setHours(0, 0, 0, 0), n: 0 };
      });
      (views || []).forEach((v) => {
        const t = new Date(v.viewed_at).getTime();
        const day = days.findLast((d) => t >= d.start);
        if (day) day.n += 1;
      });
      const active = sub?.status === 'active' && (!sub.expires_at || new Date(sub.expires_at) > new Date());
      if (!off) setS({ loading: false, views: days, bags: ids.length, chats, plan: active ? sub.plan : 'free', expiresAt: active ? sub.expires_at : null });
    })().catch(() => !off && setS((x) => ({ ...x, loading: false })));
    return () => { off = true; };
  }, [userId]);
  return s;
}

function WeekPanel({ week, signedIn, onSignIn }) {
  const total = week.views.reduce((a, d) => a + d.n, 0);
  const max = Math.max(1, ...week.views.map((d) => d.n));
  const used = Math.min(week.bags, FREE_LISTINGS);

  if (!signedIn) {
    return (
      <Card className="p-5 border-[#f0d9cc]">
        <p className="m-0 text-[15px] font-bold" style={{ color: C.text }}>See how your shop is doing</p>
        <p className="mt-1 mb-4 text-[13px]" style={{ color: C.textMuted }}>Sign in to see your views this week and which plan fits you.</p>
        <button onClick={onSignIn} className="rounded-xl border-2 px-4 py-2 text-sm font-bold" style={{ borderColor: C.border, color: C.textMid }}>Sign in</button>
      </Card>
    );
  }

  return (
    <Card className="p-5 border-[#f0d9cc]">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-[15px] font-extrabold" style={{ color: C.text }}>Your shop this week</p>
        <Badge variant="secondary" className="capitalize">{week.plan} plan</Badge>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { icon: Eye, label: 'views', value: total },
          { icon: MessageCircle, label: 'WhatsApp chats', value: week.chats ?? '—' },
          { icon: week.plan === 'free' ? ShoppingBag : Zap, label: week.plan === 'free' ? 'free bags used' : 'boost', value: week.plan === 'free' ? `${used}/${FREE_LISTINGS}` : 'On' },
        ].map(({ icon, label, value }) => (
          <div key={label} className="rounded-xl px-2 py-3 text-center" style={{ background: '#fdf3ec' }}>
            {(() => { const I = icon; return <I size={16} className="mx-auto mb-1" color={C.primary} />; })()}
            <div className="text-xl font-black tabular-nums" style={{ color: C.text }}>
              {week.loading ? <Skeleton width={36} sx={{ mx: 'auto' }} /> : typeof value === 'number' ? <CountUp value={value} /> : value}
            </div>
            <div className="text-[11px]" style={{ color: C.textMuted }}>{label}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex h-20 items-end gap-1.5" role="img" aria-label={`Views per day this week, ${total} in total`}>
        {week.views.map((d, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <Motion.div
              initial={{ height: 4 }} animate={{ height: `${Math.max(6, (d.n / max) * 64)}px` }}
              transition={{ delay: i * 0.05, type: 'spring', stiffness: 120, damping: 16 }}
              className="w-full rounded-t-md" style={{ background: i === 6 ? C.primary : '#f6c8ad' }}
              title={`${d.n} views`}
            />
            <span className="text-[10px]" style={{ color: C.textMuted }}>{d.label}</span>
          </div>
        ))}
      </div>

      {week.plan === 'free' && (
        <div className="mt-4">
          <LinearProgress variant="determinate" value={(used / FREE_LISTINGS) * 100} sx={{ height: 8, borderRadius: 4, bgcolor: '#f7e4d8' }} />
          <p className="mt-2 mb-0 text-[12.5px]" style={{ color: C.textMid }}>
            {used >= FREE_LISTINGS
              ? "You've used all 5 free listings. Pro lets you list as many bags as you want."
              : `You have ${FREE_LISTINGS - used} free listing${FREE_LISTINGS - used === 1 ? '' : 's'} left. Boosted sellers usually get more views.`}
          </p>
        </div>
      )}
    </Card>
  );
}

function PlanCard({ id, term, recommended, current, paying, onPay }) {
  const p = PLANS[id];
  const t = TERMS.find((x) => x.id === term);
  const price = PRICES[id][term];
  const monthly = Math.round(price / Number(term.slice(1)));
  return (
    <Motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="relative p-5" style={{ border: recommended ? `2.5px solid ${p.color}` : `1.5px solid ${C.border}`, boxShadow: recommended ? `0 10px 36px ${p.color}22` : undefined }}>
        <div className="flex items-start justify-between gap-2">
          <div>
            {recommended && <Badge className="mb-2" style={{ background: p.gradient }}>Recommended for you</Badge>}
            <h3 className="m-0 text-[22px] font-black" style={{ color: p.color }}>{p.name}</h3>
          </div>
          <div className="text-right">
            <div className="text-[28px] font-black tabular-nums leading-none" style={{ color: C.text }}>{naira(price)}</div>
            <div className="text-xs font-semibold" style={{ color: C.textMuted }}>{t.unit}</div>
            {term !== 'm1' && <div className="mt-1 text-[11px] font-bold text-green-700">{naira(monthly)} a month</div>}
          </div>
        </div>
        <ul className="my-4 flex list-none flex-col gap-2 p-0">
          {p.perks.map((f) => (
            <li key={f} className="flex items-center gap-2 text-[13.5px] font-semibold" style={{ color: C.text }}>
              <Check size={16} color={p.color} strokeWidth={3} /> {f}
            </li>
          ))}
        </ul>
        {current ? (
          <div className="rounded-xl py-3 text-center text-sm font-bold" style={{ background: '#f3f0ff', color: p.color }}>
            <BadgeCheck size={16} className="mr-1 inline" /> Your current plan
          </div>
        ) : (
          <ShimmerButton onClick={onPay} disabled={!!paying} style={{ background: p.gradient }}>
            {paying === id ? 'Opening payment…' : `Upgrade to ${p.name}`}
          </ShimmerButton>
        )}
      </Card>
    </Motion.div>
  );
}

export default function Pricing() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const [term, setTerm] = useState('m1');
  const [paying, setPaying] = useState(null);
  const [toast, setToast] = useState(null);
  const week = useWeek(user?.id);

  useSEO({
    title: 'Seller Plans & Pricing | BagSearch Nigeria',
    description: 'Sell more bags on BagSearch. Free, Pro (₦1,000/mo) or Premium (₦5,000/mo), plus a ₦400 one-week boost. Pay by bank transfer, USSD or card.',
    url: '/pricing',
    type: 'website',
  });

  // Pro is recommended unless the seller already has it.
  const recommended = week.plan === 'pro' ? 'premium' : 'pro';
  const order = useMemo(() => (recommended === 'pro' ? ['pro', 'premium'] : ['premium', 'pro']), [recommended]);

  const pay = (plan, payTerm) => {
    if (!user) { navigate('/login'); return; }
    const label = payTerm === 'w1' ? '1 week' : TERMS.find((x) => x.id === payTerm).label;
    setPaying(payTerm === 'w1' ? 'week' : plan);
    payForSubscription({
      plan, term: payTerm, termLabel: label, amount: PRICES[plan][payTerm],
      email: user.email || '', name: user.user_metadata?.full_name || user.email || '', userId: user.id,
      onSuccess: (r) => {
        setPaying(null);
        setToast(r.activated
          ? { ok: true, msg: `${PLANS[plan].name} is active until ${new Date(r.expiresAt).toLocaleDateString('en-NG')}.` }
          : { ok: true, msg: `Payment received. ${PLANS[plan].name} will switch on within a few minutes.` });
        setTimeout(() => navigate('/seller-listing'), 2200);
      },
      onClose: () => setPaying(null),
    });
  };

  return (
    <ThemeProvider theme={muiTheme}>
      <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #fdf8f5 0%, #ffffff 40%)', fontFamily: muiTheme.typography.fontFamily }}>
        <header className="mx-auto flex max-w-xl items-center justify-between px-4 py-4">
          <div onClick={() => navigate('/')} className="flex cursor-pointer items-center gap-2">
            <LogoIcon size={28} />
            <span className="text-lg font-black" style={{ color: C.text }}>BagSearch</span>
          </div>
          <button onClick={() => navigate(-1)} className="flex items-center gap-1 rounded-xl border-[1.5px] bg-white px-3 py-2 text-[13px] font-bold" style={{ borderColor: C.border, color: C.textMid }}>
            <ArrowLeft size={15} /> Back
          </button>
        </header>

        <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 pb-16">
          <div>
            <h1 className="m-0 text-[clamp(26px,6vw,36px)] font-black leading-tight" style={{ color: C.text }}>Sell more bags on BagSearch</h1>
            <p className="mt-2 mb-0 text-[15px]" style={{ color: C.textMuted }}>Start free. Upgrade when you want more buyers to see you.</p>
          </div>

          <WeekPanel week={week} signedIn={!!user} onSignIn={() => navigate('/login')} />

          {week.plan === 'free' && (
            <Card className="flex items-center gap-3 p-4" style={{ background: '#fff4e0', borderColor: '#f4d9a6' }}>
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: '#f5c46b' }}><Rocket size={20} color="#5a3a00" /></div>
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[14px] font-extrabold" style={{ color: C.text }}>Not ready? Try Pro for a week</p>
                <p className="m-0 text-[12.5px]" style={{ color: C.textMid }}>Your bags go up in search for 7 days</p>
              </div>
              <button onClick={() => pay('pro', 'w1')} disabled={!!paying}
                className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-black text-[#3c2a0c] disabled:opacity-60" style={{ background: '#e8a93a' }}>
                {paying === 'week' ? '…' : '₦400'}
              </button>
            </Card>
          )}

          <ToggleButtonGroup exclusive fullWidth size="small" value={term} onChange={(_, v) => v && setTerm(v)} aria-label="How long to pay for"
            sx={{ bgcolor: '#f7ece4', p: 0.5, borderRadius: 999, '& .MuiToggleButton-root': { border: 0, borderRadius: '999px !important', textTransform: 'none', fontWeight: 700, color: C.textMid, py: 0.8, flexDirection: 'column', lineHeight: 1.2 },
              '& .Mui-selected': { bgcolor: '#fff !important', color: `${C.text} !important`, boxShadow: '0 1px 4px rgba(0,0,0,.1)' } }}>
            {TERMS.map((t) => (
              <ToggleButton key={t.id} value={t.id}>
                {t.label}
                {t.note && <span style={{ fontSize: 10.5, color: '#15803d', fontWeight: 800 }}>{t.note}</span>}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          {order.map((id) => (
            <PlanCard key={id} id={id} term={term} recommended={id === recommended && week.plan !== 'premium'}
              current={week.plan === id} paying={paying} onPay={() => pay(id, term)} />
          ))}

          {week.expiresAt && (
            <p className="m-0 text-center text-[12.5px]" style={{ color: C.textMuted }}>
              Your plan runs until {new Date(week.expiresAt).toLocaleDateString('en-NG')}. Paying again adds time on top.
            </p>
          )}

          <Card className="p-4" style={{ borderColor: C.border }}>
            <p className="m-0 text-[14px] font-extrabold" style={{ color: C.text }}>Free plan</p>
            <p className="mt-1 mb-0 text-[13px]" style={{ color: C.textMuted }}>5 bags, 1 video a day, seller profile and WhatsApp button. Free forever.</p>
          </Card>

          <div className="flex flex-wrap justify-center gap-2">
            {['Bank transfer', 'USSD', 'Card'].map((m) => <Badge key={m} variant="outline">{m}</Badge>)}
          </div>

          <section>
            <h2 className="mb-3 text-xl font-black" style={{ color: C.text }}>Questions</h2>
            {[
              { q: 'Does my plan renew by itself?', a: 'No. You pay once for the time you choose. We remind you before it ends, and paying again early adds the new time on top.' },
              { q: 'How do I pay?', a: 'Through Flutterwave by bank transfer, USSD or debit card, in Naira.' },
              { q: 'What does Search Boost do?', a: 'Your bags show higher in search, so more buyers see them. Premium sellers show first, including on the home page.' },
              { q: 'What is the ₦400 week?', a: 'Seven days of Pro: unlimited bags and Search Boost. A cheap way to see if boosting brings you more buyers.' },
            ].map((f) => (
              <Accordion key={f.q} disableGutters elevation={0} sx={{ border: `1.5px solid ${C.border}`, borderRadius: '14px !important', mb: 1, '&:before': { display: 'none' } }}>
                <AccordionSummary expandIcon={<ChevronDown size={18} />}><span className="text-[14px] font-bold" style={{ color: C.text }}>{f.q}</span></AccordionSummary>
                <AccordionDetails><p className="m-0 text-[13.5px] leading-relaxed" style={{ color: C.textMuted }}>{f.a}</p></AccordionDetails>
              </Accordion>
            ))}
          </section>

          <p className="m-0 text-center text-xs" style={{ color: C.textMuted }}>
            Payments are processed securely by Flutterwave. © {new Date().getFullYear()} BagSearch Nigeria.
          </p>
        </main>

        <Snackbar open={!!toast} autoHideDuration={6000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
          {toast ? <Alert severity="success" variant="filled" onClose={() => setToast(null)}>{toast.msg}</Alert> : <span />}
        </Snackbar>
      </div>
    </ThemeProvider>
  );
}
