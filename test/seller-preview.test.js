'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { test } = require('node:test');
const sharp = require('sharp');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'listai-preview-'));
Object.assign(process.env, {
  LISTER_STATE_DIR: directory,
  LISTER_HOSTED: 'true',
  GOOGLE_CLIENT_ID: 'test-google-id',
  GOOGLE_CLIENT_SECRET: 'test-google-secret',
  EBAY_CLIENT_ID: 'test-ebay-id',
  EBAY_CLIENT_SECRET: 'test-ebay-secret',
  EBAY_REFRESH_TOKEN: 'legacy-local-only-marker',
  SELLER_TOKEN_KEY: crypto.randomBytes(32).toString('hex'),
  RESEND_API_KEY: '',
  EMAIL_FROM: ''
});

const { startWebGuiServer } = require('../webServer');
const scope = require('../lib/sellerScope');
const localFetch = global.fetch;

test('hosted: two independent sellers keep drafts, images and eBay credentials private', async (t) => {
  const refreshes = [];
  const providers = [];
  t.mock.method(global, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const body = new URLSearchParams(options.body || '');
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({ access_token: body.get('code') });
    }
    if (url.hostname === 'www.googleapis.com') {
      const id = options.headers.Authorization.split(' ')[1];
      return Response.json({ email: id + '@example.com', sub: 'subject-' + id, name: id, email_verified: id !== 'unverified' });
    }
    if (url.pathname === '/identity/v1/oauth2/token') {
      const id = body.get('code');
      if (id) return Response.json({ access_token: id, refresh_token: 'refresh-' + id });
      const refresh = body.get('refresh_token');
      refreshes.push(refresh);
      return Response.json({ access_token: refresh + '-access' });
    }
    if (url.hostname === 'api.ebay.com') {
      providers.push(options.headers.Authorization);
      return Response.json({
        fulfillmentPolicies: [{ name: options.headers.Authorization.split(' ')[1] }]
      });
    }
    throw new Error('Unexpected outbound request: ' + url.origin);
  });

  const server = startWebGuiServer(0);
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const request = (route, cookie, options = {}) => localFetch(base + route, {
    redirect: 'manual', ...options,
    headers: { ...(cookie && { Cookie: cookie }), ...options.headers }
  });
  const post = (route, cookie, data) => request(route, cookie, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  async function signIn(id) {
    const login = await request('/api/auth/google/login');
    assert.equal(login.status, 302);
    const state = new URL(login.headers.get('location')).searchParams.get('state');
    const cookie = login.headers.getSetCookie()[0].split(';')[0];
    return request('/api/auth/google/callback?' + new URLSearchParams({ state, code: id }), cookie);
  }
  async function connect(cookie, id) {
    const res = await request('/api/auth/ebay/login', cookie);
    assert.equal(res.status, 302);
    const state = new URL(res.headers.get('location')).searchParams.get('state');
    const callback = '/api/auth/ebay/callback?' + new URLSearchParams({ state, code: id });
    return { state, callback };
  }
  const sessionCookie = res => res.headers.getSetCookie().find(value => value.startsWith('sessionId=')).split(';')[0];
  const session = await request('/api/auth/session');
  assert.equal(session.status, 200);
  assert.deepEqual(await session.json(), { authenticated: false, user: null, googleLoginEnabled: true, hostedPreview: true });
  for (const [route, mime] of [['/studio', 'text/html'], ['/studio.js', 'text/javascript'], ['/studio.css', 'text/css']]) {
    const page = await request(route);
    assert.equal(page.status, 200);
    assert.ok(page.headers.get('content-type').startsWith(mime));
  }
  assert.equal((await request('/api/history')).status, 401);
  assert.equal((await request('/api/auth/google/callback?code=alice')).status, 400);
  assert.equal((await signIn('unverified')).status, 403);

  const alice = sessionCookie(await signIn('alice'));
  const bob = sessionCookie(await signIn('bob'));
  const ac = await connect(alice, 'shop-alice');
  const bc = await connect(bob, 'shop-bob');
  assert.equal((await request(ac.callback, bob)).status, 400);
  assert.equal((await request(ac.callback, alice)).status, 302);
  assert.equal((await request(ac.callback, alice)).status, 400);
  assert.equal((await request(bc.callback, bob)).status, 302);
  const [ap, bp] = await Promise.all([request('/api/ebay/policies', alice), request('/api/ebay/policies', bob)]);
  assert.equal((await ap.json()).fulfillment[0].name, 'refresh-shop-alice-access');
  assert.equal((await bp.json()).fulfillment[0].name, 'refresh-shop-bob-access');
  assert.deepEqual(refreshes.sort(), ['refresh-shop-alice', 'refresh-shop-bob']);
  assert.equal(providers.length, 6);
  const aliceRoot = scope.accountRoot(path.join(directory, 'data'), 'subject-alice');
  const stored = fs.readFileSync(path.join(aliceRoot, 'ebay-connection.json'), 'utf8');
  assert.doesNotMatch(stored, /refresh-shop-alice/);
  assert.equal(process.env.EBAY_REFRESH_TOKEN, 'legacy-local-only-marker');

  const pixels = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#0d7590' } }).png().toBuffer();
  const spruce = await post('/api/images/spruce', alice, { image: 'data:image/png;base64,' + pixels.toString('base64') });
  assert.equal(spruce.status, 200);
  const image = await spruce.json();
  assert.equal(image.uploadedUrl, null);
  assert.equal((await request(image.localUrl, alice)).status, 200);
  assert.equal((await request(image.localUrl, bob)).status, 404);
  assert.equal((await request(image.localUrl)).status, 401);

  const sku = 'SAME-SKU';
  const draft = (title, imageUrls) => ({
    sku, imageUrls,
    listing: { title, description: '<p>Complete ' + title + ' description</p>', suggestedPrice: 19, categoryId: '1', condition: 'NEW', upc: '123456789012', internalNotes: 'Do not export' }
  });
  assert.equal((await post('/api/save-draft', alice, draft('Alice item', [image.localUrl]))).status, 200);
  assert.equal((await post('/api/export/mercari', bob, { sku })).status, 404);
  assert.equal((await post('/api/save-draft', bob, draft('Bob item', [image.localUrl]))).status, 200);
  const ae = await (await post('/api/export/mercari', alice, { sku })).json();
  const be = await (await post('/api/export/mercari', bob, { sku })).json();
  assert.match(ae.copyPaste.description, /Complete Alice item description/);
  assert.equal(ae.images.length, 1);
  assert.doesNotMatch(JSON.stringify(ae), /Do not export/);
  assert.equal(be.copyPaste.title, 'Bob item');
  assert.deepEqual(be.images, []);
  const ah = await (await request('/api/history', alice)).json();
  assert.deepEqual(ah.listings.map(item => item.title), ['Alice item']);

  assert.equal((await post('/api/publish', alice, {})).status, 403);
  assert.equal((await post('/api/billing/create-checkout-session', alice, {})).status, 403);
  assert.equal((await request('/api/auth/ebay/connection', alice, { method: 'DELETE' })).status, 204);
  assert.equal((await (await request('/api/status', alice)).json()).ebayAuthenticated, false);
  assert.equal((await (await request('/api/status', bob)).json()).ebayAuthenticated, true);
});

test('hosted guard remains default-deny and identifies uploads without accepting traversal', () => {
  assert.equal(scope.isPreviewRoute('/api/unknown', 'GET'), false);
  assert.equal(scope.isPreviewRoute('/api/ebay/location', 'POST'), false);
  assert.equal(scope.uploadPath('/unused', '/uploads/../secret.jpg'), null);
  assert.equal(scope.uploadPath('/unused', '/uploads/%2e%2e/secret.jpg'), null);
});
