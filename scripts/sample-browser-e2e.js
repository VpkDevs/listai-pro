'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium, expect } = require('playwright/test');

const samplePaths = new Set(['/try', '/try/workbench.css', '/try/workbench.js', '/try/cup-front.svg', '/try/cup-top.svg', '/favicon.ico']);

async function journey(browser, base, mobile) {
  const width = mobile ? 390 : 1280;
  const ctx = await browser.newContext({
    viewport: { width, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile,
    permissions: ['clipboard-read', 'clipboard-write']
  });
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    const sampleRequests = [];
    let inSample = false;
    page.on('pageerror', error => errors.push(error.message));
    await ctx.route('**/*', route => {
      const request = route.request();
      const target = new URL(request.url());
      if (inSample) sampleRequests.push([target.origin, target.pathname, request.method()]);
      if (target.origin !== base || (inSample && !samplePaths.has(target.pathname))) return route.abort();
      return route.continue();
    });

    await page.goto(base + '/landing');
    await expect(page.getByRole('link', { name: /Try a sample listing/ })).toBeVisible();
    assert.doesNotMatch(await page.locator('body').innerText(), /recently-sold|live sold comps|avg sold/i);
    inSample = true;
    await page.getByRole('link', { name: /Try a sample listing/ }).click();
    await page.waitForURL(base + '/try');
    await expect(page.getByRole('heading', { name: /A listing you can make your own/ })).toBeVisible();
    if (process.env.SAMPLE_SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(process.env.SAMPLE_SCREENSHOT_DIR, mobile ? 'sample-mobile.png' : 'sample-desktop.png'), fullPage: true });
    }
    const image = page.locator('#hero-image');
    await expect(image).toHaveJSProperty('complete', true);
    assert.ok(await image.evaluate(img => img.naturalWidth > 0));
    await page.getByRole('button', { name: 'Glaze detail' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Glaze detail' })).toHaveAttribute('aria-pressed', 'true');
    await expect(image).toHaveAttribute('src', '/try/cup-top.svg');
    await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth));
    assert.equal(await page.evaluate(() => innerWidth), width);

    await page.getByLabel('Listing title').fill('Edited Indigo Mug');
    await page.getByLabel(/Asking price/).fill('0');
    await page.getByRole('button', { name: 'Copy listing' }).click();
    await expect(page.getByLabel(/Asking price/)).toBeFocused();
    await expect(page.locator('#export-text')).toBeEmpty();
    await page.getByLabel(/Asking price/).fill('19.75');
    await page.getByLabel('Description', { exact: true }).fill('Hand-glazed ceramic. Shelf wear on the foot.');
    await page.getByLabel('Condition').selectOption({ label: 'Used – good' });
    await page.getByRole('button', { name: 'Copy listing' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toContainText('Listing copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Edited Indigo Mug\nAsking price: $19.75\nCondition: Used – good\n\nHand-glazed ceramic. Shelf wear on the foot.');

    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
    await page.getByRole('button', { name: 'Copy listing' }).click();
    await expect(page.getByRole('status')).toContainText('Clipboard unavailable');
    await expect(page.getByLabel('Listing text')).toBeFocused();
    assert.equal(await page.getByLabel('Listing text').evaluate(el => el.selectionEnd - el.selectionStart), (await page.getByLabel('Listing text').inputValue()).length);
    await page.getByRole('button', { name: 'Reset sample' }).click();
    await expect(page.getByRole('status')).toHaveText('Sample restored.');
    await expect(page.getByLabel('Listing title')).toHaveValue(/Indigo Stoneware Mug/);
    await expect(image).toHaveAttribute('src', '/try/cup-front.svg');
    await page.getByLabel('Listing title').fill('Not persisted');
    await page.reload();
    await expect(page.getByLabel('Listing title')).toHaveValue(/Indigo Stoneware Mug/);
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, '']);
    assert.deepEqual(await ctx.cookies(), []);
    assert.deepEqual(errors, []);
    assert.ok(sampleRequests.some(([, pathname]) => pathname === '/try/cup-top.svg'));
    assert.deepEqual(sampleRequests.filter(([origin, pathname, method]) => origin !== base || !samplePaths.has(pathname) || method !== 'GET'), []);
    console.log((mobile ? '390px touch Chromium' : 'Desktop Chromium') + ': landing, edits, keyboard, image views, copy and fallback, reset, no provider calls or saved guest data.');
  } finally {
    await ctx.close();
  }
}

async function main() {
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'listai-sample-'));
  Object.assign(process.env, {
    LISTER_STATE_DIR: state, LISTER_BIND_HOST: '127.0.0.1',
    NODE_ENV: 'production', GOOGLE_CLIENT_ID: 'fixture-id', GOOGLE_CLIENT_SECRET: 'fixture-secret'
  });
  const fetchLocal = global.fetch;
  global.fetch = (url, options) => {
    if (new URL(url).hostname !== '127.0.0.1') throw new Error('Unexpected provider request');
    return fetchLocal(url, options);
  };
  const server = require('../webServer').startWebGuiServer(0);
  let browser;
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    assert.equal((await fetchLocal(base + '/api/history')).status, 401, 'The sample must not open seller history');
    assert.equal((await fetchLocal(base + '/health')).status, 200);
    const sample = await fetchLocal(base + '/try', { method: 'HEAD' });
    assert.equal(sample.status, 200);
    assert.match(sample.headers.get('content-security-policy'), /connect-src 'none'/);
    assert.equal(sample.headers.get('set-cookie'), null);
    assert.equal(await sample.text(), '');
    assert.equal((await fetchLocal(base + '/try', { method: 'POST' })).status, 405);
    const missing = await fetchLocal(base + '/try/missing.js');
    assert.notEqual(missing.status, 200);
    browser = await chromium.launch({ executablePath: process.env.SAMPLE_CHROMIUM_PATH || undefined });
    for (const mobile of [false, true]) await journey(browser, base, mobile);
    const { historyPath, billingDbPath } = require('../config');
    assert.equal(fs.existsSync(historyPath), false);
    assert.equal(fs.existsSync(billingDbPath), false);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(state, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
