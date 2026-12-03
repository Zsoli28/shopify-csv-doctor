# WORKLOG — Shopify CSV Doctor / Cleaner

> Living handoff log for any agent continuing this project. Update this file after every completed milestone.

## Project Context
- **Vercel Project:** `csv-to-json-converter` (`prj_9ZnLicqfOalonPryS94cDgLaHMPP`)
- **Team:** `double-eagles-projects` (`team_6BdIaUWbatO5ka540sq15r1w`)
- **Live URL:** https://csv-to-json-converter-beta.vercel.app/
- **Workspace:** `c:\Users\Zsolt\Documents\11\shopify` (linked via `vercel link`)
- **Stack:** Vite 6 + React 19 + TypeScript + Tailwind CSS (CDN in `index.html`) + PapaParse + Lucide React + Vercel Functions (`/api/*`)

## Completed
- [x] Vercel CLI `68.5.0` installed & authenticated as `codcanada23-3280`; Vercel plugin + MCP verified
- [x] Disabled `ssoProtection` on `csv-to-json-converter` (public `200 OK`)
- [x] Linked workspace and downloaded all 12 original deployment files
- [x] Installed npm dependencies (`npm install`)
- [x] Implemented `lib/shopifyCsv.ts`:
  - `decodeCsvBuffer`: strips UTF-8 BOM, repairs Windows-1252 mojibake to UTF-8, normalizes line endings
  - `diagnoseShopifyCsv`: trims header whitespace, surfaces PapaParse quote/parse errors, highlights missing/invalid `Handle`, missing `Title`, invalid `Variant Price` / `Variant Compare At Price`, and non-Shopify headers
  - `autoFixShopifyCsv`: auto-generates slugified `Handle`s, normalizes currency/comma prices (`$24,99` -> `24.99`), trims cell values
  - `heuristicMapHeaders` & `applyColumnMapping`: instant local fallback + column transformation
- [x] Rebuilt `App.tsx` and `index.html` as **Shopify CSV Doctor & Cleaner** (and fixed `@vercel/speed-insights/react`)
  - Ingyenes Diagnosztikai és Tisztítási Mód: UTF-8/BOM javítás + fejléc-tisztítás + pirossal kiemelt diagnosztikai előnézet + ingyenes tisztított CSV és JSON letöltés + 1-kattintásos hibás minta CSV betöltés
  - Pro UI: AI Column Mapper tab, Image URL Checker tab, 1-Click Auto-Fix & Export, Stripe `$29` Lifetime unlock flow
- [x] Created Vercel Functions in `api/`:
  - `api/check-images.ts` — concurrent `HEAD`/`GET` image URL health checker (up to 50 unique URLs)
  - `api/ai-map.ts` — AI column mapper using `AI_GATEWAY_API_KEY` or `GEMINI_API_KEY` (headers + first 5 sample rows)
  - `api/checkout.ts` — Stripe Checkout (`mode=payment`, `$29.00` USD Lifetime)
  - `api/verify-session.ts` — verifies Stripe Checkout `session_id`
- [x] Verified `npx tsc --noEmit` and `npm run build` pass (`dist/index.html`, `dist/assets/index-D6B6XZFh.js`)

## Next Steps (When Ready to Deploy)
1. **Set Vercel Environment Variables** (via `vercel env add` or Vercel Dashboard):
   - `STRIPE_SECRET_KEY` — required for `/api/checkout` and `/api/verify-session`
   - `AI_GATEWAY_API_KEY` or `GEMINI_API_KEY` — required for `/api/ai-map`
   - *(Note: `api/check-images.ts` works out-of-the-box with zero env vars)*
2. **Note on `rootDirectory`:** Check if the Vercel project's `rootDirectory` is currently `src` or `null` before deploying from `c:\Users\Zsolt\Documents\11\shopify` (since files are now at the workspace root, `rootDirectory` should be `null`).
3. **Deploy to Production:** Run `vercel deploy --prod` from `c:\Users\Zsolt\Documents\11\shopify` and test live endpoints (`/api/check-images`, `/api/ai-map`, `/api/checkout`).
