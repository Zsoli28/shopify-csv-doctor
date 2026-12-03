# Shopify CSV Doctor & Cleaner

A professional web application designed for Shopify merchants, store owners, and agencies to diagnose, clean, repair, and convert Shopify product CSV files effortlessly.

---

## Features

### 1. Free Diagnostic & Cleaning Tool (Lead Magnet)
- **UTF-8 & BOM Repair:** Automatically strips UTF-8 BOM characters and fixes Windows-1252 encoding artifacts (*mojibake*).
- **Header & Cell Normalization:** Trims whitespace from headers, validates missing or invalid `Handle` and `Title` columns.
- **Price Formatting Fixes:** Normalizes currency symbols and comma separators (e.g., `$24,99` -> `24.99`).
- **Diagnostic Preview:** Instantly highlights errors and warnings in red.
- **Free Export:** Download cleaned CSV and JSON files instantly.
- **Sample CSV:** 1-click loading of a sample broken Shopify CSV for quick testing.

### 2. Pro Features (Unlocked via Stripe)
- **AI Column Mapper:** Intelligently maps non-standard CSV columns to Shopify schema using Gemini AI.
- **Image URL Health Checker:** Concurrent `HEAD`/`GET` link verification for all product image URLs.
- **1-Click Auto-Fix & Export:** Instant cleanup and export.
- **Stripe Checkout:** Secure `$29.00 USD` Lifetime access payment flow.

---

## Tech Stack

- **Frontend:** Vite 6, React 19, TypeScript, Tailwind CSS, PapaParse, Lucide React
- **Backend:** Vercel Serverless Functions (`/api/*`)
- **APIs:** Gemini API / AI Gateway, Stripe Checkout

---

## Local Development

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Zsoli28/shopify-csv-doctor.git
   cd shopify-csv-doctor
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables (optional for local testing):**
   Create a `.env.local` file:
   ```env
   STRIPE_SECRET_KEY=sk_live_...
   GEMINI_API_KEY=AIzaSy...
   ```

4. **Run the development server:**
   ```bash
   npm run dev
   ```

---

## Deployment on Vercel

1. Connect your GitHub repository to Vercel.
2. Set the required Environment Variables in the Vercel Dashboard:
   - `STRIPE_SECRET_KEY`
   - `GEMINI_API_KEY` (or `AI_GATEWAY_API_KEY`)
3. Deploy to production!
