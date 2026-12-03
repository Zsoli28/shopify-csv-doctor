# #BuildInPublic Twitter / X Mini-Series: Shopify CSV Doctor & Cleaner

A 5-part engagement thread series documenting the creation, coding, AI integration, monetization, and launch of Shopify CSV Doctor & Cleaner.

---

### Part 1: The Hook & The Problem (Day 1)
**Tweet 1/5:**
If you've ever spent 3 hours trying to figure out why Shopify rejected your product CSV with a cryptic error like "Line 42: Missing Handle", you know the absolute pain of e-commerce migrations. 😤

So, I decided to build a tool to fix it. Here is how I'm building it #buildinpublic 🧵👇

**Tweet 2/5:**
Excel exports mess up UTF-8 encoding, headers get extra whitespace, prices turn into `$24,99` instead of `24.99`, and image links break. 

Merchants waste hours manually debugging CSVs before importing to Shopify. That's broken.

**Tweet 3/5:**
The goal: Build a web app that instantly diagnoses every error, auto-fixes common formatting issues, and cleans Shopify CSVs in 1 click. Free for basic use, Pro features for power users. 

Let's look at the tech stack. ⚡

---

### Part 2: The Tech Stack & Core Engine (Day 2)
**Tweet 1/5:**
What goes into building a lightning-fast CSV doctor for Shopify? 🛠️

Here is the stack I chose for speed and reliability #buildinpublic 🧵👇

**Tweet 2/5:**
- Frontend: Vite 6 + React 19 + TypeScript + Tailwind CSS
- CSV Parser: PapaParse for robust client-side parsing
- Backend: Vercel Serverless Functions (`/api/*`) for secure server operations

**Tweet 3/5:**
Implemented a robust cleaning engine (`lib/shopifyCsv.ts`):
- Strips UTF-8 BOM & repairs Windows-1252 mojibake artifacts
- Auto-slugifies missing handles & normalizes comma prices
- Real-time red-highlighted diagnostic preview

Try the live diagnostic tool: https://csv-to-json-converter-beta.vercel.app ✨

---

### Part 3: Adding AI Magic (Day 3)
**Tweet 1/5:**
What happens when a supplier sends you a CSV with completely wild column names like `Prod_Name` or `Item_Cost` instead of Shopify's standard `Title` and `Variant Price`? 🤖

You bring in AI. Here is how I built the AI Column Mapper #buildinpublic 🧵👇

**Tweet 2/5:**
Using Gemini AI (`api/ai-map.ts`), the app reads your custom CSV headers and first 5 sample rows, then intelligently maps them to the exact Shopify schema in seconds.

No more manual column matching headaches. 🧠✨

**Tweet 3/5:**
Combined with an Image URL health checker that concurrently verifies up to 50 image links via `HEAD`/`GET` requests, it's a complete store migration lifeline. 

Live preview: https://csv-to-json-converter-beta.vercel.app 🚀

---

### Part 4: Monetization & Stripe Checkout (Day 4)
**Tweet 1/5:**
How do you turn a free developer tool into a profitable micro-SaaS? 💰

Here is how I integrated Stripe Checkout into the Shopify CSV Doctor #buildinpublic 🧵👇

**Tweet 2/5:**
Strategy:
- Free Lead Magnet: Instant BOM repair, header trimming, and red-highlighted error preview.
- Pro Unlock ($29 USD Lifetime): AI Column Mapper, Image URL Checker, 1-Click Auto-Fix & Export.

**Tweet 3/5:**
Backend: Built serverless Stripe Checkout sessions (`api/checkout.ts`) and session verification (`api/verify-session.ts`) using secure Restricted Keys (`rk_live_...`). 

Frictionless payment -> Instant Pro unlock. 💳🚀

---

### Part 5: Launch Day & What's Next (Day 5)
**Tweet 1/5:**
It's live! 🚀 

After 5 days of building, coding, testing, and deploying, **Shopify CSV Doctor & Cleaner** is officially live on Vercel. 

Here is what I learned building this micro-SaaS in public #buildinpublic 🧵👇

**Tweet 2/5:**
Key takeaways:
1. Solve a real, painful problem (Shopify CSV errors).
2. Lead with free utility (diagnostic tool), upsell power features (AI + image check).
3. Keep the stack lean (Vite + React + Vercel Serverless).

**Tweet 3/5:**
Check it out, test your broken Shopify CSVs, and let me know what you think! 

🔗 Live App: https://csv-to-json-converter-beta.vercel.app
🐙 GitHub: https://github.com/Zsoli28/shopify-csv-doctor

Thanks for following the journey! 🚀
