<h1 align="center">👜 BagSearch</h1>

<p align="center">
  <b>Snap a bag. Find a bag.</b><br>
  Nigeria's AI-powered marketplace for buying and selling designer bags. Upload any photo to find matching bags instantly.
</p>

<p align="center">
  <a href="https://www.bagsearch.shop"><img src="https://img.shields.io/badge/Live%20site-bagsearch.shop-111111?style=for-the-badge" alt="Live site"></a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind">
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/PWA-installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA">
</p>

---

## ✨ Overview

Finding a specific bag in Nigeria usually means scrolling through dozens of Instagram pages and WhatsApp statuses. BagSearch puts buyers and sellers in one place: shoppers can **search with a photo**, and vendors get a free storefront with payments built in.

- 📸 **Visual search**: upload or snap a photo of any bag and get visually similar listings, ranked by match
- 🛍️ **Marketplace**: browse by category and location, hot deals, factory-direct listings and a cart
- 🏪 **Seller storefronts**: every vendor gets a shareable page (`/seller/your-shop`) with their products and reviews
- 🧑‍💼 **Seller tools**: onboarding, product upload, listing management, bank details and paid boost plans to promote listings
- 💳 **Secure payments**: Flutterwave checkout with split payments, so funds go to each seller's subaccount and are released after delivery
- 🔐 **Seller verification**: a selfie check at sign-up (MediaPipe face detection), reviewed by an admin, to reduce fake vendors
- 🔔 **Push notifications**: order, review and admin alerts through Web Push
- 💬 **WhatsApp enquiries**: buyers can message a seller about a product in one tap
- 📱 **Installable PWA**: works like an app on mobile, with offline caching
- 🔎 **SEO-ready**: prerendered pages, dynamic sitemap, Open Graph tags and clean product URLs

## 🧠 How visual search works

Each product image is turned into a **512-number fingerprint** in the browser, using an 8×8 grid of colour and edge information read with the Canvas API. No external AI model or download is needed. Fingerprints are stored in Supabase, and when a shopper uploads a photo, its fingerprint is compared with every listing using **cosine similarity**, so the closest matches come first.

## 🛠️ Tech stack

| Area | Tools |
|---|---|
| Framework | React 19, Vite, React Router |
| Styling & UI | Tailwind CSS v4, Radix UI |
| Animation | Framer Motion, GSAP, Anime.js |
| Data & auth | Supabase (Postgres, Auth, Storage, Edge Functions) |
| Payments | Flutterwave (checkout, subaccounts, webhooks) |
| Images | Cloudinary |
| Computer vision | Canvas-based image fingerprints, MediaPipe face detection |
| Serverless API | Vercel functions (payments, webhooks, sitemap) |
| PWA | vite-plugin-pwa, Web Push |

## 📁 Project structure

```
src/
├── home.jsx, Product.jsx, productDetail.jsx   # Shopping pages
├── factoryDirect.jsx, factoryPost.jsx         # Factory Direct (browse + post a bag)
├── Sellerlisting.jsx, createProduct.jsx, …    # Seller dashboard
├── components/       # Shared UI (incl. photo/PhotoSearch, FaceCapture, tour/GuidedTour)
├── config/           # loginPause.js: one switch to pause logins
├── services/         # Supabase API, visual search, notifications
└── utils/            # Slugs, categories, locations, WhatsApp links, security
api/                  # Vercel functions: Flutterwave subaccounts, webhook, payouts, sitemap
supabase/
├── functions/        # Edge functions: push notifications, contact email, account deletion
├── migrations/       # Database schema
└── manual/           # One-off SQL: daily notification schedule, adding a factory account
database/             # Older SQL scripts from earlier development, kept for reference
scripts/              # Build helpers, send-push-all.sh, image-search tools
```

## 🚀 Getting started

**Requirements:** Node.js 20+, a free [Supabase](https://supabase.com) project, and a [Cloudinary](https://cloudinary.com) account. A [Flutterwave](https://flutterwave.com) test account is only needed for payments.

```bash
# 1. Clone the repo
git clone https://github.com/TTech-spec/bagsearch-marketplace.git
cd bagsearch-marketplace

# 2. Install dependencies
npm install

# 3. Create a .env file in the project root (never commit it)
```

```env
# Browser (safe to expose)
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
VITE_CLOUDINARY_CLOUD_NAME=your-cloud-name
VITE_CLOUDINARY_UPLOAD_PRESET=your-unsigned-preset
VITE_FLUTTERWAVE_PUBLIC_KEY=FLWPUBK_TEST-xxxx
VITE_WEB_PUSH_PUBLIC_KEY=your-vapid-public-key
VITE_APP_URL=http://localhost:5173
VITE_GEMINI_API_KEY=your-gemini-key

# Server only (set these in Vercel, never in the browser)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
FLUTTERWAVE_SECRET_KEY=FLWSECK_TEST-xxxx
FLUTTERWAVE_WEBHOOK_HASH=your-webhook-hash
```

**Set up the database:** run the files in `supabase/migrations/` in order in the Supabase SQL editor, then `supabase/product_image_embeddings.sql`.

```bash
# 4. Start the dev server
npm run dev
```

## 📜 Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Generate the sitemap, build, copy the face-check files, and prerender pages for SEO |
| `npm run preview` | Preview the production build |
| `npm run lint` | Lint the code with ESLint |

## 🧰 Admin tasks (Supabase dashboard)

| Task | Where |
|---|---|
| Approve factory posts | Table `factory_products`: set `status` to `approved` |
| Review seller selfies | Storage bucket `seller-selfies`, then table `seller_face_checks`: set `status` |
| Review seller NIN | Table `seller_verifications` |
| Send a notification to everyone | `/admin/notify` on the site (needs `PUSH_TRIGGER_SECRET`) |

Supabase Edge Function secrets for notifications: `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_VAPID_SUBJECT`, `PUSH_TRIGGER_SECRET`.

## 👨‍💻 Author

**Adekola Timothy**, Front-End & Mobile App Developer

[![Portfolio](https://img.shields.io/badge/Portfolio-Visit-ecc766?style=flat-square)](https://my-portfolio-self-nine-52.vercel.app/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=flat-square&logo=linkedin)](https://linkedin.com/in/adekola-timothy-28a05433b)
[![GitHub](https://img.shields.io/badge/GitHub-TTech--spec-181717?style=flat-square&logo=github)](https://github.com/TTech-spec)

---

<p align="center">⭐ If you like this project, give it a star!</p>
