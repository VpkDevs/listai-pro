# ListAI Pro — Launch Readiness, Buyer, KPI & NFR Scorecard

> **Updated:** December 6, 2026 | **Product:** ListAI Pro (`VpkDevs/listai-pro`) | **Model:** Multi-channel AI photo-to-listing SaaS (+ optional self-hosted license)  
> **Honesty note:** Every metric, capability, and cost figure below is tied directly to verified source code or real Google Gemini / Stripe pricing. Live customer counts and revenue begin at **$0** until Stripe live mode is turned on and customers subscribe — `/api/kpis` reports only actual persisted data.

---

## 1. The Real Problem It Solves

Solo resellers, thrifters, trading-card sellers, and consignment shops lose hours every week photographing items, typing titles/descriptions/specifics, researching sold prices across sites, calculating marketplace fees, checking trademark/VeRO risks, and re-typing the same item into multiple apps.

**ListAI Pro** turns product photos into reviewed, price-checked listing drafts, publishes directly to **4 marketplaces** (**eBay, Shopify, WooCommerce, Etsy**), and produces formatted ready-to-upload export files for **6 more** (**Mercari, Poshmark, Depop, Grailed, Facebook Marketplace, Whatnot**) — **10 total channels** — while keeping every seller in full approval control before anything goes live. It also replaces separate spreadsheets with built-in **P&L analytics**, **QuickBooks `.IIF` / Schedule C tax CSV exports**, **Code 128B warehouse bin labels**, and a **Chrome extension** page capture tool.

---

## 2. Target Buyers & Ideal Customer Profiles

| Segment | Who They Are | Core Pain | Best-Fit Plan | Realistic Willingness to Pay |
| :--- | :--- | :--- | :--- | :--- |
| **Part-Time Flippers** | Weekend thrift, garage-sale, sneaker, & trading-card sellers (30–250 items/mo) | Death pile of unphotographed inventory sitting in closets; hates typing item specifics | **Free BYOK** (10/mo) → **Pro** ($19/mo · 300/mo) | High — pays for itself if 1–2 extra items sell per month |
| **Full-Time Multi-Channel Resellers** | Solo/duo e-commerce sellers moving 300–1,000 items/mo across 3–6 apps | Cross-listing copy-paste fatigue, repricing, tax prep, and VA coordination | **Power Seller** ($49/mo · 1,000/mo · 3 seats) | Very high — replaces 2–3 separate $25–$40/mo tools |
| **Consignment & Estate-Sale Teams** | Small resale shops, pawn/liquidation teams, & high-volume card breakers | Managing listers, tracking warehouse bins, high seasonal listing bursts | **Agency** ($149/mo · 3,500/mo · 10 seats) + **Credit Boosts** | Strong — low cost per seat ($14.90/seat/mo) |

**First acquisition channels (lowest cost, highest intent):**
- Facebook Marketplace / Mercari / Poshmark / Whatnot reseller groups (lead with a 60-second photo-to-10-channel screen recording)
- `r/Flipping`, `r/eBaySellerAdvice`, `r/Mercari`, `r/poshmark`, `r/reselling` (value-first posts following subreddit promo rules)
- Short-form TikTok / YouTube Shorts ("listing a thrift haul in one pass without typing")
- Local San Antonio estate-sale / card-shop resellers for first 3–5 feedback interviews

---

## 3. Pricing, Unit Economics & Path to $500+/Month

| Plan / Add-On | Price | Annual (2 Months Free) | Allowance | Team Seats | Est. Max AI Cost (@ $0.015/item) | Est. Gross Margin After Stripe + AI |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Free (Starter BYOK)** | $0 | — | 10 / month (buyer's own Gemini key) | 1 | **$0.00** (buyer's key) | N/A (zero AI burn) |
| **Pro** | **$19/mo** | $190/yr | 300 / month | 1 | ~$4.50 (at 100% cap) | **~72%–90%+** (typical ~50% usage) |
| **Power Seller** | **$49/mo** | $490/yr | 1,000 / month | 3 | ~$15.00 (at 100% cap) | **~66%–88%+** |
| **Agency** | **$149/mo** | $1,490/yr | 3,500 / month | 10 | ~$52.50 (at 100% cap) | **~62%–86%+** |
| **Credit Boost +100** | **$9 one-time** | — | +100 this month | — | ~$1.50 | **~77%** |
| **Credit Boost +500** | **$29 one-time** | — | +500 this month | — | ~$7.50 | **~70%** |

*AI cost verified range: ~$0.01–$0.017 per Gemini Vision listing (`$0.015` midpoint used in `/api/kpis`). Stripe fee: `2.9% + $0.30` per transaction.*

### Exact Subscribers Needed for the $500/Month Floor (Tracked Live in `/api/kpis`)
- **27–28 Pro subscribers** ($19/mo → $513–$532 gross; ~$485–$508 after Stripe fees)
- **OR 11 Power Seller subscribers** ($49/mo → $539 gross; ~$520 after Stripe fees)
- **OR 4 Agency subscribers** ($149/mo → $596 gross; ~$578 after Stripe fees)
- **OR Realistic Blended Mix:** 10 Pro ($190) + 5 Power Seller ($245) + 1 Agency ($149) = **$584/mo gross MRR**

> **Payout timing note:** New Stripe accounts typically hold the **very first payout for 7–14 days** before moving to ~2-business-day rolling payouts. Triggering a live $1 test charge as soon as Stripe is connected starts that clock immediately. For **0-day instant cashflow**, a self-hosted desktop license zip can also be offered on Ko-fi or Payhip as a companion option.

---

## 4. Measurable KPIs (Wired Live via `GET /api/kpis`)

| Category | KPI | Source Field in `/api/kpis` | Early Launch Target (First 60 Days) |
| :--- | :--- | :--- | :--- |
| **North Star** | Verified AI listings generated / month | `business.usage.listingsGeneratedThisMonth` | 1,000+ listings/mo |
| **Revenue** | Monthly Recurring Revenue (MRR) | `business.revenue.mrrUsd` | **$500/mo** (Phase 1 floor) |
| **Revenue** | Annual Recurring Revenue (ARR) | `business.revenue.arrUsd` | $6,000+ |
| **Revenue** | Average Revenue Per Paid Account (ARPA) | `business.revenue.arpaUsd` | $25–$40/mo |
| **Expansion** | One-time Credit Boost revenue | `business.revenue.creditPackRevenueUsd` | 10%+ of monthly revenue |
| **Activation** | Signups who generate ≥ 1 listing | `business.funnel.activationRatePct` | ≥ 40% |
| **Conversion** | Free accounts converting to paid | `business.funnel.paidConversionRatePct` | ≥ 8%–12% |
| **Retention Risk** | Past-due + cancel-pending accounts | `business.accounts.pastDue`, `cancelPending` | < 5% monthly churn |
| **Unit Economics** | Estimated gross margin after AI costs | `business.unitEconomics.estimatedGrossMarginPct` | ≥ 70% |

---

## 5. Non-Functional Requirements (NFR) & SLO Matrix

| NFR Category | Concrete Standard / Target | Implemented Mechanism | Status |
| :--- | :--- | :--- | :--- |
| **Availability** | `< 1.0%` HTTP 5xx error rate | `GET /health` liveness, `GET /ready` readiness (drains `503` on shutdown), `gracefulShutdown`, single-decrement `activeRequests` guard | Verified |
| **Performance / Latency** | Non-AI interactive API `p95 <= 500ms` | Rolling per-endpoint `p50 / p95 / p99` telemetry in `GET /api/metrics` and `GET /api/kpis` | Verified |
| **Security — Auth & Isolation** | Multi-tenant operator separation | Operator-only (`403 OPERATOR_ONLY`) on `/api/config`, `/api/config/save`, `/api/logs`, `/api/logs/stream`, `/api/kpis` in hosted mode; API routes blocked from asset-extension auth bypass; constant-time SHA-256 `API_KEY` check | Verified |
| **Security — SSRF** | Zero internal/cloud-metadata access | Blocks IPv4 private/loopback/CGNAT/link-local/multicast, decimal/hex IP literals, IPv6 ULA/link-local/IPv4-mapped hex (`::ffff:7f00:1`), cloud metadata hostnames, and re-validates every HTTP redirect hop (`maxRedirects: 0`, max 5 hops) | Verified |
| **Security — Input & Exports** | Prevent injection attacks | CSV formula neutralization (CWE-1236) on listing & QuickBooks/tax CSVs while preserving signed numbers; `.env` newline/null-byte injection blocked; malformed percent-encoding returns `400`; `path.relative` traversal guard on `/press/*`; no wildcard CORS on SSE logs; `APP_URL` allowed in CORS | Verified |
| **Billing Integrity** | Zero free upgrades or double grants | HMAC-SHA256 Stripe webhook signatures + 5-minute replay window + idempotent Credit Boost event deduplication (`processedCreditEvents`) + lowercase email normalization | Verified |
| **BYOK Honesty** | Never silently bill house key | Failed user-key generations return explicit `USER_KEY_FAILED` (`502`), zero fallback to house key, zero allotment decrement | Verified |
| **Resilience & Memory** | Survive traffic spikes & upstream outages | Bounded `latencyData` (200 endpoint cap + 404 normalization), bounded IP rate-limit Maps (2,000 cap + `Retry-After`), bounded `md5Cache` (500 FIFO), SSE log stream cap (20 clients), 10s email `AbortSignal.timeout`, HTTP `requestTimeout`/`headersTimeout`/`keepAliveTimeout`, domain circuit breakers, Dead-Letter Queue retries | Verified |
| **Deployability** | One-command container & cloud boot | Hardened `Dockerfile` (`npm ci --omit=dev`, non-root `node` user, `HOST=0.0.0.0`, `HEALTHCHECK`), `.dockerignore` excluding private docs/state, `railway.toml` healthcheck, persistent volume warning in `/api/kpis` & `/ready` | Verified |
| **Observability** | End-to-end request tracing | `X-Request-Id` response header linked to `AsyncLocalStorage` structured JSON logs + log secret scrubbing | Verified |

---

## 6. Go-Live Checklist (What's Done vs. Founder Actions)

### Already Completed & Verified Locally
- Core web app, landing page, FAQ, press kit, Terms of Service, Privacy Policy, and Chrome extension
- Pricing synced across app logic, landing page, FAQ, press kit, and Terms (`$0` BYOK / `$19` / `$49` / `$149` + `$9` / `$29` boosts + annual 2-months-free)
- All false/stale marketing claims removed (accurate 2-dependency disclosure, 10-channel breakdown, honest 2-business-day support target)
- All security, SSRF, billing idempotency, cloud binding, and KPI/SLO checks hardened and verified by automated tests

### Remaining External Founder Steps (Wait for Explicit Approval Before Each)
1. **Pick a public repo firewall review:** Ensure only clean product code (never private working papers in `docs/founder/`) is pushed publicly.
2. **Deploy to Railway (or any Docker host):** Attach a persistent volume at `/data` (`LISTER_STATE_DIR=/data`), set `APP_URL`, `ADMIN_EMAILS`, `API_KEY`, `GOOGLE_CLIENT_ID/SECRET`, and `GEMINI_API_KEY`.
3. **Connect Stripe live mode:** Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, point Stripe webhook to `<APP_URL>/api/billing/webhook`, and run a `$1` live test transaction to start the 7–14 day payout seasoning window.
4. **Test eBay via eBay Sandbox only** (while highlighting the 9 other channels — especially Mercari, Poshmark, Depop, Grailed, Facebook Marketplace, and Whatnot exports — during launch demos).
5. **Publish first demo video & invite 5–10 resellers** onto the free tier, watching activation and conversion directly in `/api/kpis`.
