'use strict';

// Run with a Playwright-enabled Node environment:
//   npx playwright install chromium --only-shell
//   node scripts/studio-browser-smoke.js
// This exercises the real customer-facing assets against deterministic API fixtures.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const publicDir = path.join(__dirname, '..', 'public');
const studio = {
  '/studio': ['studio.html', 'text/html'],
  '/studio.css': ['studio.css', 'text/css'],
  '/studio.js': ['studio.js', 'text/javascript'],
};
const left = {
  sku: 'BLUE-001', title: 'Blue ceramic cup', price: 12, status: 'DRAFT',
  timestamp: '2026-12-02T00:00:00Z',
  listingDetails: { description: '<p>Ocean glaze.</p><p>A studio original.</p>', imageUrls: ['https://example.test/private.jpg'] }
};
const right = { sku: 'PINK-001', title: 'Pink glass vase', price: null, status: 'ACTIVE' };
let rejectCatalog = false;
let signedIn = true;
let servedExports = [];

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

const server = http.createServer((req, res) => {
  if (studio[req.url]) {
    const [filename, type] = studio[req.url];
    res.writeHead(200, { 'Content-Type': type });
    res.end(fs.readFileSync(path.join(publicDir, filename)));
  } else if (req.url === '/api/auth/session') {
    json(res, 200, { authenticated: signedIn, hostedPreview: true, googleLoginEnabled: true });
  } else if (req.url === '/api/history') {
    const failed = rejectCatalog;
    rejectCatalog = false;
    json(res, failed ? 500 : 200, failed ? { error: 'private details' } : { listings: [left, right] });
  } else if (/^\/api\/export\/(mercari|depop)$/.test(req.url) && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const { sku } = JSON.parse(body);
      servedExports.push([req.url, sku]);
      const item = [left, right].find(value => value.sku === sku);
      if (!item) return json(res, 404, { error: 'Not found' });
      json(res, 200, { success: true, sku, images: item.listingDetails?.imageUrls || [], copyPaste: {
        title: item.title, description: item.listingDetails?.description, price: item.price, sku,
        internalNotes: 'DO NOT DISPLAY', costOfGoods: 1
      } });
    });
  } else {
    res.writeHead(404);
    res.end();
  }
});

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.STUDIO_CHROMIUM_PATH || undefined });
    const root = `http://127.0.0.1:${server.address().port}`;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await ctx.newPage();
    const errors = [];
    const external = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('request', request => { if (!request.url().startsWith(root)) external.push(request.url()); });

    rejectCatalog = true;
    await page.goto(root + '/studio');
    await page.getByText('Couldn’t load the catalog.').waitFor();
    await page.getByRole('button', { name: 'Try again' }).click();
    const cup = page.getByRole('button', { name: /Blue ceramic cup/i });
    const vase = page.getByRole('button', { name: /Pink glass vase/i });
    await cup.waitFor();
    assert.equal(await vase.count(), 1);
    await page.getByRole('combobox', { name: 'Status' }).selectOption('DRAFT');
    assert.equal(await vase.count(), 0);
    await page.getByLabel('Search').fill('no match');
    await page.getByText('No listings match those filters.').waitFor();
    await page.getByLabel('Search').fill('blue-001');
    await cup.click();
    await page.locator('#checks').getByText('1 photo reference').waitFor();
    await page.getByLabel('Marketplace').selectOption('depop');
    await page.getByRole('button', { name: 'Prepare export' }).click();
    await page.getByRole('heading', { name: 'Depop export' }).waitFor();
    assert.deepEqual(servedExports, [['/api/export/depop', 'BLUE-001']]);
    assert.match(await page.locator('#export-fields').innerText(), /Ocean glaze/);
    assert.doesNotMatch(await page.locator('#export-fields').innerText(), /DO NOT DISPLAY|costOfGoods/i);
    await page.getByRole('button', { name: 'Copy description' }).click();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Ocean glaze/);
    await page.getByRole('button', { name: 'Copy listing' }).click();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Blue ceramic cup/);
    if (process.env.STUDIO_SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(process.env.STUDIO_SCREENSHOT_DIR, 'studio-desktop.png'), fullPage: true });
    }
    await page.getByLabel('Marketplace').selectOption('mercari');
    assert.equal(await page.getByRole('heading', { name: 'Depop export' }).isVisible(), false);

    await page.setViewportSize({ width: 360, height: 780 });
    await page.getByLabel('Search').fill('');
    await page.getByRole('combobox', { name: 'Status' }).selectOption('');
    await vase.click();
    await page.locator('#checks').getByText('Add photos').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'selected-title');
    if (process.env.STUDIO_SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(process.env.STUDIO_SCREENSHOT_DIR, 'studio-mobile.png'), fullPage: true });
    }

    signedIn = false;
    await page.reload();
    await page.getByRole('link', { name: 'Sign in with Google' }).waitFor();
    assert.equal(await cup.count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('Studio browser smoke passed: retry, signed-in catalog, filters, preflight, export, clipboard, mobile viewport, auth gate.');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
