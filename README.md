# BagSearch

BagSearch ([bagsearch.shop](https://www.bagsearch.shop)) is a marketplace for bags in Nigeria. Buyers find bags by text or by photo and buy from verified sellers; sellers run a storefront; bag factories post wholesale listings in **Factory Direct**.

## Tech stack

| Part | Tool |
|---|---|
| Web app | React 19 + Vite, React Router, Framer Motion, GSAP |
| Database, login, storage, server functions | Supabase |
| Payments and seller payouts | Flutterwave |
| Image uploads | Cloudinary |
| Hosting | Vercel (deploys automatically from `main`) |
| Installable app + phone notifications | PWA service worker (`src/sw.js`) + Web Push |

## Run it locally

```bash
npm install
```

Create a `.env` file in the project root (it is git-ignored, never commit it) with the variables listed below, then:

```bash
npm run dev
```

Other commands:

- `npm run build` — sitemap, production build, face-check files, and pre-rendered pages for SEO
- `npm run lint` — code checks

## Environment variables

**In the browser app** (`.env` locally, and Vercel → Settings → Environment Variables). These are visible to anyone who opens the site, so only public keys go here:

| Name | What it is |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase public (anon) key |
| `VITE_APP_URL` | Site address, e.g. `https://www.bagsearch.shop` |
| `VITE_FLUTTERWAVE_PUBLIC_KEY` | Flutterwave public key |
| `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, `VITE_CLOUDINARY_FOLDER` | Cloudinary uploads |
| `VITE_WEB_PUSH_PUBLIC_KEY` | Public key for phone notifications |
| `VITE_GEMINI_API_KEY` | Gemini key used by the app |

**Server only** (Vercel environment variables for the `api/` functions — never prefix these with `VITE_`):
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH`.

**Supabase Edge Function secrets** (Supabase → Edge Functions → Secrets):
`WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_VAPID_SUBJECT`, `PUSH_TRIGGER_SECRET`.

## Project layout

| Folder | What's in it |
|---|---|
| `src/` | The web app. Pages are the top-level `.jsx` files; shared pieces are in `src/components/` |
| `src/config/loginPause.js` | One switch to pause logins and show a "Database error" notice |
| `api/` | Vercel server functions: Flutterwave webhook, payouts, sitemap |
| `supabase/functions/` | Supabase Edge Functions: push notifications, contact email, account deletion, Flutterwave subaccounts |
| `supabase/migrations/` | Database changes for recent features (run in the Supabase SQL editor) |
| `supabase/manual/` | One-off SQL: daily notification schedule, adding a factory account |
| `database/` | Older SQL scripts from earlier development, kept for reference |
| `scripts/` | Build helpers (`prerender.mjs`, `copy-face-wasm.mjs`), `send-push-all.sh`, and image-search tools |
| `public/` | Static files (icons, the face-check model, robots.txt) |
| `docs/` | Setup notes for notifications and an earlier security review |

## Main features

- **Search** by text, budget, or **photo** (visual search)
- **Seller storefronts** with reviews, verification (NIN and a live selfie at sign-up), and Flutterwave payouts
- **Factory Direct**: factories post bags with price (optional), minimum order and WhatsApp; posts are approved before buyers see them
- **Phone notifications**: a sign-up prompt on the home page, daily scheduled messages, and an admin sender at `/admin/notify`
- First-visit **onboarding** and **guided tours**

## Admin tasks (Supabase dashboard)

- **Approve factory posts:** table `factory_products`, set `status` to `approved`
- **Review seller selfies:** storage bucket `seller-selfies`, then table `seller_face_checks`, set `status`
- **Review seller NIN:** table `seller_verifications`
- **Send a notification to everyone:** `/admin/notify` on the site (needs the `PUSH_TRIGGER_SECRET`)
