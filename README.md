# 🚀 ListAI Pro — Multi-Channel Reseller AI Listing Platform

The multi-channel reselling platform sold as **ListAI Pro**. Scan folders or upload photos, spruce images, evaluate comps using IQR outlier filtering, inspect visual flaws, check trademark/VeRO policies, publish directly to **eBay, Shopify, WooCommerce, and Etsy**, and export formatted upload files for **Mercari, Poshmark, Depop, Grailed, Facebook Marketplace, and Whatnot** (**10 total channels**).

Built on native Node.js core APIs and vanilla frontend HTML/CSS/JS, with two direct runtime dependencies (`axios` for HTTP, `sharp` for image processing) — see `docs/DEPENDENCIES.md`. For target buyers, pricing margins, KPI definitions, and NFR/SLO standards, see `docs/LAUNCH_READINESS_SCORECARD.md`.

### Pricing Tiers
- **Free (Starter BYOK):** $0/mo — 10 AI listings/mo using your own Google Gemini API key
- **Pro:** $19/mo ($190/yr, 2 months free) — 300 AI listings/mo
- **Power Seller:** $49/mo ($490/yr, 2 months free) — 1,000 AI listings/mo + 3 team seats
- **Agency:** $149/mo ($1,490/yr, 2 months free) — 3,500 AI listings/mo + 10 team seats
- **Credit Boost Packs:** +100 listings ($9 one-time) · +500 listings ($29 one-time)

---

## 🏗️ Directory Layout & Codebase Architecture

```
listai-pro/
├── chrome-extension/     # Manifest V3 browser scraping extension
│   ├── manifest.json     # Extension setup settings
│   ├── content.js        # Amazon/eBay/Shopify/Poshmark listing scraper
│   ├── popup.html/js     # Scraped item viewer and sync buttons
│   └── background.js     # Background worker communications
├── public/               # Frontend Assets & Dashboard GUI
│   ├── index.html        # Main Outfit-styled dark-mode reseller dashboard
│   └── landing.html      # Customer-facing marketing/billing landing page
├── scratch/              # Active runtime databases (billing_status.json)
├── uploads/              # Image processing temporary uploads directory
├── bootstrap.js          # Interactive configuration wizard
├── start.js              # Concurrently spawns webServer and Watcher Daemon
├── config.js             # Global environment configurations & VeRO list
├── crossPost.js          # Cross-posting controllers and DLQ processor
├── ebayClient.js         # eBay API operations, Comps pricing, & Repricer
├── geminiClient.js       # Google Gemini Vision inspection and schema fixes
├── simple-lister-pro.js  # Automatic folder watch-daemon scanner
├── utils.js              # Atomic JSON files locking, logs, & PowerShell sprucing
└── test-suite.js         # Comprehensive unit and integration test suite
```

---

## 🛠️ Quick Start Guide

### Try the sample workbench

Open `/landing` and choose **Try a sample listing**, or visit `/try` directly. The two illustrated sample views and editable draft work without an account, a key, a payment, or a marketplace connection. Edits live only in the current tab. Copy produces plain text, not a post or a photo package. Sample prices are illustrative; the real dashboard uses active asking prices or estimates, not sold-price evidence.

Run `npx playwright install chromium --only-shell` and `npm run test:sample` to test the guest path in desktop and mobile Chromium. The test exercises the actual HTTP routes and blocks external requests. It does not cover Android hardware, AI generation, sign-in, publishing, or billing.


### 1. Run the Configuration Wizard
Before starting the application, run the interactive bootstrap wizard to check environment preconditions and initialize your `.env` file settings:
```bash
node bootstrap.js
```
The configurator will ask you for:
- Chrome Extension secure API Key (generates a random secure default).
- Google Gemini API Key.
- eBay Client ID, Client Secret, and User Refresh Token.
- (Optional) Shopify subdomain and admin tokens.

### 2. Launch the Application Processes
Start the concurrent process runner to boot both the Web UI server and the background Watcher Daemon concurrently:
```bash
node start.js
```
The lister is now running!
- **Dashboard Interface**: [http://127.0.0.1:45900](http://127.0.0.1:45900) (default port; override with `PORT`)
- **Watcher Daemon Scanner**: Watching the working directory for newly placed images.

---

## 🛍️ Chrome Extension Installation

Integrate Amazon, eBay, Shopify, Poshmark, and Mercari scrapers directly with your local dashboard:
1. Open Chrome and navigate to `chrome://extensions/`.
2. Toggle **Developer mode** on in the top-right corner.
3. Click **Load unpacked** in the top-left corner.
4. Select the `listai-pro/chrome-extension/` directory.
5. Click on the extension popup, enter your dashboard API Key (from your `.env` file), and start scraping. Scraped products instantly sync to your lister dashboard as drafts.

---

## 🚦 Enterprise Reliability Features

- **Domain-Specific Circuit Breakers**: Isolates connectivity failures (eBay vs. Shopify). If one service encounters 5 consecutive network errors, it trips and immediately returns fallback comps or queue requests without blocking other functional channels.
- **Dead-Letter Queue (DLQ)**: Failed WooCommerce, Etsy, or Shopify cross-posts are automatically queued in a DLQ (`pending-syncs.json`) with detailed error logs, and retried automatically every 5 minutes in the background.
- **Built-In Rate Limiting**: Sliding token bucket rate limiter intercepts API endpoints, returning 429 to prevent brute force or dashboard abuse.
- **Self-Healing Storage**: All listing database reads and writes enforce file locks, backing up copies to `.bak` files. If primary database corruption is ever detected, the system auto-recovers from the backup database cleanly.
- **Structured Audit Logging & Tracing**: Structured JSON logging propagates `X-Request-Id` trace IDs globally using `AsyncLocalStorage` with secret scrubbing.
- **Health, Readiness & Live KPIs**: Built-in `GET /health` (liveness), `GET /ready` (drain-aware readiness), `GET /api/metrics` (`p50`/`p95`/`p99` latency + error rate + SLO checks), and `GET /api/kpis` (verified MRR, activation, unit economics & `$500/mo` floor progress; operator-only in hosted mode).
- **Security & Billing Integrity**: SSRF hostname + redirect-hop validation, CSV formula neutralization (CWE-1236), constant-time API key checks, hosted multi-tenant operator isolation, and idempotent Stripe webhook credit-pack processing.

---

## 🧪 Testing and Verification

Verify the system integration by running the native test suite containing **205 tests**:
```bash
npm test
```
All mock network layers, image sprucing rules, pricing strategies, and API callbacks will be checked.
