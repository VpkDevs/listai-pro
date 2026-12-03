# 🚀 ListAI Pro — eBay Multi-Channel Lister

The multichannel reselling platform sold as **ListAI Pro**. Scan folders, automatically spruce images, evaluate comps using IQR pricing filters, perform visual flaw analysis, check VeRO policies, and cross-list to eBay, Shopify, WooCommerce, and Etsy, with file export to Mercari and Poshmark.

Built on native Node.js core APIs and vanilla frontend HTML/CSS/JS, with exactly two runtime dependencies (`axios` for HTTP, `sharp` for image processing) — see `docs/DEPENDENCIES.md`.

---

## 🏗️ Directory Layout & Codebase Architecture

```
ebay-lister-pro/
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
├── start.js              # Starts the web server in the foreground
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

### 1. Install dependencies and configure the app

Use Node.js 22 or later (Node 24 is used for the container). Install from the checked-in lockfile with `npm ci`.

Before starting the application, run the interactive bootstrap wizard to check environment preconditions and initialize your `.env` file settings:
```powershell
node bootstrap.js
```
The configurator will ask you for:
- Chrome Extension secure API Key (generates a random secure default).
- Google Gemini API Key.
- eBay Client ID, Client Secret, and User Refresh Token.
- (Optional) Shopify subdomain and admin tokens.

### 2. Start the dashboard
Run the web server:
```powershell
node start.js
```
- **Listing Studio**: [http://127.0.0.1:45900/studio](http://127.0.0.1:45900/studio) to review saved drafts before cross-listing.
- **Dashboard Interface**: [http://127.0.0.1:45900](http://127.0.0.1:45900) (default port; override with `PORT`)
- **Folder watcher**: Disabled. Use the dashboard for metered generations.

For a remote instance, read [Hosted seller preview](docs/HOSTED_PREVIEW.md) before deploying. Marketplace publishing and new checkout remain disabled in that mode.

---

## 🛍️ Chrome Extension Installation

Integrate Amazon, eBay, Shopify, Poshmark, and Mercari scrapers directly with your local dashboard:
1. Open Chrome and navigate to `chrome://extensions/`.
2. Toggle **Developer mode** on in the top-right corner.
3. Click **Load unpacked** in the top-left corner.
4. Select the `ebay-lister-pro/chrome-extension/` directory.
5. Click on the extension popup, enter your dashboard API Key (from your `.env` file), and start scraping. Scraped products instantly sync to your lister dashboard as drafts.

---

## 🚦 Enterprise Reliability Features

- **Domain-Specific Circuit Breakers**: Isolates connectivity failures (eBay vs. Shopify). If one service encounters 5 consecutive network errors, it trips and immediately returns fallback comps or queue requests without blocking other functional channels.
- **Dead-Letter Queue (DLQ)**: Failed WooCommerce, Etsy, or Shopify cross-posts are automatically queued in a DLQ (`pending-syncs.json`) with detailed error logs, and retried automatically every 5 minutes in the background.
- **Built-In Rate Limiting**: Sliding token bucket rate limiter intercepts API endpoints, returning 429 to prevent brute force or dashboard abuse.
- **Self-Healing Storage**: All listing database reads and writes enforce file locks, backing up copies to `.bak` files. If primary database corruption is ever detected, the system auto-recovers from the backup database cleanly.
- **Structured Audit Logging**: Structured JSON logging propagates request trace IDs globally using `AsyncLocalStorage` for trace transparency.

---

## 🧪 Testing and Verification

Run the unit and HTTP integration tests:
```sh
npm ci
npm test
```
All mock network layers, image sprucing rules, pricing strategies, and API callbacks will be checked.


## Deployment and health checks

The app listens on `127.0.0.1` by default. Set `LISTER_BIND_HOST=0.0.0.0` only
on a managed deployment or private container network. Docker and Railway
already set this. Set up Google sign-in and verify authentication before
making a deployment publicly reachable; keep configuration, credentials,
and state out of Git. In Docker, mount a writable volume at `/data` (the
image runs as the Node user), and bind the host port to loopback unless
traffic goes through an authenticated deployment or trusted reverse proxy.

```sh
docker build -t listai-pro .
docker run --rm -p 127.0.0.1:45900:45900 -v listai-pro-data:/data listai-pro
curl -fsS http://127.0.0.1:45900/health
```

- `GET /health/live`: HTTP 200 if the server can answer. Use it for liveness.
- `GET /health`: HTTP 200 when persistent state and uploads are writable;
  HTTP 503 otherwise. Use it for readiness and deploy checks.
- Both accept HEAD. Neither checks eBay, Gemini, or Stripe, or exposes
  internal paths and diagnostics. Verify those integrations separately.

See [Project health](docs/PROJECT_HEALTH.md) for CI and release checks.
