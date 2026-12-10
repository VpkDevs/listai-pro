# Hosted seller preview

List AI Pro has two operating modes. Local loopback keeps existing single-operator workflows. Production, Railway, an explicitly external bind, or `LISTER_HOSTED=true` enables a **draft-and-export preview**. It requires seller sign-in for API operations and images even if Google OAuth is not configured. This is not a paid launch.

## Seller experience

Sign in, create a listing in the dashboard, save it, then select **Prepare export** on its history row to open that draft in Listing Studio. The preview uses a default-deny API list. Shared marketplace publishing, inventory sync, repricing, configuration, team features, and new checkout are disabled in this mode. This is intentional until independently verified end to end. Existing cancellation and billing portal routes remain available; do not run a paid pilot on this branch.

Per-account directories hold drafts, templates and photos. The directory is derived from the stable Google subject after a verified-email check; neither SKU nor a path supplied by a browser chooses the seller. An older local installation’s global files are **not** automatically copied or assigned to any account. Back up the existing installation and plan a reviewed migration before switching modes.

## Deploy as a private preview

- Start on HTTPS with a persistent volume, one server process and working Google OAuth credentials and redirect URL. In-memory sessions do not survive a restart or support multiple replicas.
- To enable per-seller eBay connection, configure the eBay application ID, secret and redirect name, and provision a stable 32-byte hex `SELLER_TOKEN_KEY` as a deployment secret (`openssl rand -hex 32`). Without it, OAuth connection fails closed. The key encrypts refresh tokens using AES-GCM; rotating the key currently requires reconnecting each seller.
- The browser session owns the eBay OAuth state. A callback consumes the state before exchange. Disconnect removes the locally stored token; it does not revoke access at eBay.
- Keep marketplace writes off until independently owned test shops have passed connect, publish, retry, relist, disconnect, and rollback checks. Shared credentials are never a hosted fallback.
- Before broader exposure, complete retention/deletion and backup restore exercises, move the file stores to a transactional datastore, and verify rate limits behind the trusted proxy. Route controls and automated tests do not establish regulatory compliance.

## Evidence and quality gates

`npm test` runs the existing suite and hosted-preview suites. `npm run test:preview:coverage` writes LCOV for the new tests. It can be imported as `sonar.javascript.lcov.reportPaths=coverage-preview.lcov` into an existing SonarQube project after configuration. It is not a whole-repo coverage gate or evidence that a Sonar analysis ran.

Run `npx playwright install chromium --only-shell` followed by `npm run test:browser` to verify the desktop and mobile browser flows. The browser suite uses a deterministic AI response; the app serves, saves, reopens and exports the draft through the actual HTTP routes. Nothing is published.

The two-seller test uses real HTTP requests and real local image processing with simulated Google and eBay transport. It verifies two shops, two sessions, one shared SKU across accounts, separate drafts and images, state binding, and disabled hosted publish and checkout routes. It does not open a live provider session.

## Product research and design

[List Perfectly's catalog, draft and templates offering](https://listperfectly.com/pricing/) and [Vendoo's inventory-to-crosslisting workflow](https://help.vendoo.co/en/articles/6260301-what-is-the-purpose-of-each-add-on-feature) make centralized inventory a baseline. Listing Studio differentiates on the handoff: give sellers a place to inspect what an export includes, spot missing media, and explicitly copy the listing without pretending anything was published. This is an original workflow built on existing List AI Pro APIs, not a copy of competitor UI, content, or code.
