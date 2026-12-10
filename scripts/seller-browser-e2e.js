'use strict';

// Exercise the actual seller UI and server; fake only the AI/provider response.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { chromium, expect } = require('playwright/test');
const sharp = require('sharp');

async function exercise(browser, root, photo, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    hasTouch: mobile, isMobile: mobile, permissions: ['clipboard-read', 'clipboard-write']
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    const failures = [];
    page.on('response', response => {
      if (response.status() === 429) failures.push('Rate-limited: ' + new URL(response.url()).pathname);
    });
    page.on('pageerror', error => failures.push(error.message));
    await context.route('**/*', route => route.request().url().startsWith(root + '/') ? route.continue() : route.abort());
    const title = mobile ? 'Porcelain dish on mobile' : 'Porcelain dish on desktop';
    const description = '<p>Glazed porcelain in excellent condition.</p>';
    const photoRes = await context.request.post(root + '/api/images/spruce', { data: { image: 'data:image/png;base64,' + photo.toString('base64') } });
    assert.equal(photoRes.status(), 200);
    const { localUrl } = await photoRes.json();
    assert.match(localUrl, /^\/uploads\//);
    let submittedPhoto;
    await page.route('**/api/analyze', route => {
      submittedPhoto = route.request().postDataJSON().images[0];
      return route.fulfill({ json: { listing: { title, description, suggestedPrice: 18, categoryId: '1', condition: 'NEW', upc: '123456789012' }, imageUrls: [localUrl] } });
    });
    await page.goto(root + '/');
    await page.locator('#autoSpruceToggle').uncheck();
    await page.locator('#fileInput').setInputFiles({ name: 'dish.png', mimeType: 'image/png', buffer: photo });
    await page.locator('#previewContainer img').first().waitFor();
    await page.locator('#analyzeBtn').click();
    await expect(page.locator('#title')).toHaveValue(title);
    assert.equal(submittedPhoto, 'data:image/png;base64,' + photo.toString('base64'));
    const editedTitle = title + ' (edited)';
    await page.locator('#title').fill(editedTitle);
    await page.locator('#price').fill('25');
    async function save() {
      const [{ sku }] = await Promise.all([
        page.waitForResponse(res => res.url().endsWith('/api/save-draft') && res.request().method() === 'POST', { timeout: 20_000 })
          .then(response => { assert.equal(response.status(), 200); return response.json(); }),
        page.waitForEvent('load', { timeout: 25_000 }),
        mobile ? page.locator('#draftBtn').tap() : page.locator('#draftBtn').click()
      ]);
      assert.ok(sku);
      return sku;
    }
    async function openHistory() {
      if (await page.locator('#sidebarToggle').isVisible()) await page.locator('#sidebarToggle').click();
      await page.locator('#nav-history').click();
      return page.getByRole('row').filter({ hasText: editedTitle });
    }
    const sku = await save();
    let row = await openHistory();
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.locator('#title')).toHaveValue(editedTitle);
    await expect(page.locator('#price')).toHaveValue('25');
    await expect(page.locator('#previewContainer img')).toHaveCount(1);
    await page.locator('#description').fill('<p>Updated after reopening.</p>');
    await page.locator('#description').blur();
    assert.equal(await save(), sku);
    row = await openHistory();
    await expect(row).toHaveCount(1);
    await row.getByRole('link', { name: 'Prepare export' }).click();
    assert.equal(new URL(page.url()).hash, '#sku=' + encodeURIComponent(sku));
    await expect(page.locator('#selected-title')).toHaveText(editedTitle);
    await expect(page.locator('#checks')).toContainText('1 photo reference');
    await expect(page.locator('#selected-image img')).toHaveCount(1);
    for (const [market, label] of [['mercari','Mercari'], ['poshmark','Poshmark'], ['depop','Depop'], ['grailed','Grailed'], ['facebook','Facebook Marketplace'], ['whatnot','Whatnot']]) {
      await page.getByRole('combobox', { name: /Marketplace/ }).selectOption(market);
      await page.getByRole('button', { name: 'Prepare export' }).click();
      await expect(page.getByRole('heading', { name: label + ' export' })).toBeVisible();
      await expect(page.locator('#export-fields')).toContainText(editedTitle);
      await expect(page.locator('#export-fields')).toContainText('Updated after reopening.');
    }
    await page.getByRole('button', { name: 'Copy listing' }).click();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Updated after reopening/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(failures, []);
    console.log((mobile ? 'Mobile' : 'Desktop') + ': upload, edit/save, reopen/update same SKU, image retention, six exports and clipboard passed.');
  } finally {
    await context.close();
  }
}

async function main() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'listai-browser-'));
  Object.assign(process.env, { LISTER_STATE_DIR: directory, LISTER_HOSTED: 'false', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });
  const nativeFetch = global.fetch;
  global.fetch = (input, options) => {
    const target = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (target.hostname !== '127.0.0.1') throw new Error('Outbound network is disabled in the browser test');
    return nativeFetch(input, options);
  };
  const { startWebGuiServer, resetRateLimits } = require('../webServer');
  const server = startWebGuiServer(0);
  let browser;
  try {
    await once(server, 'listening');
    browser = await chromium.launch({ executablePath: process.env.STUDIO_CHROMIUM_PATH || undefined });
    const root = 'http://127.0.0.1:' + server.address().port;
    const photo = await sharp({ create: { width: 600, height: 600, channels: 3, background: '#197d96' } }).png().toBuffer();
    for (const mobile of [false, true]) {
      // Separate test visitors share a loopback IP here. Keep each full journey
      // subject to the production limiter, with a fresh bucket for each visitor.
      resetRateLimits();
      await exercise(browser, root, photo, mobile);
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
