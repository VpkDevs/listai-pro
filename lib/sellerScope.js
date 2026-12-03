'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');

const contexts = new AsyncLocalStorage();
const PREVIEW_ROUTES = new Set([
  '/api/auth/session', '/api/auth/google/login', '/api/auth/google/callback',
  '/api/auth/logout', '/api/auth/ebay/login', '/api/auth/ebay/callback', '/api/auth/ebay/connection',
  '/api/status', '/api/user/gemini-key', '/api/billing/webhook',
  '/api/billing/cancel', '/api/billing/portal',
  '/api/history', '/api/save-draft', '/api/draft/autosave', '/api/templates',
  '/api/images/spruce', '/api/analyze', '/api/enhance',
  '/api/categories/search', '/api/ebay/policies', '/api/ebay/location', '/api/ebay/conditions', '/api/ebay/aspects'
]);

function isHosted() {
  return process.env.NODE_ENV === 'production' ||
    process.env.LISTER_HOSTED === 'true' ||
    (Boolean(process.env.LISTER_BIND_HOST) && !['127.0.0.1', 'localhost', '::1'].includes(process.env.LISTER_BIND_HOST)) ||
    process.env.ALLOW_EXTERNAL_HOSTS === 'true' ||
    Boolean(process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_PUBLIC_DOMAIN);
}

function isPreviewRoute(pathname, method) {
  if ((pathname === '/api/ebay/location' || pathname === '/api/ebay/policies') && method !== 'GET') return false;
  return PREVIEW_ROUTES.has(pathname) ||
    /^\/api\/export\/(mercari|poshmark|depop|grailed|facebook|whatnot)$/.test(pathname);
}

function accountRoot(dataDir, subject) {
  const id = crypto.createHash('sha256').update('google:' + subject).digest('hex');
  return path.join(dataDir, 'sellers', id);
}

function storePath(base, parts) {
  const context = contexts.getStore();
  const root = context?.root;
  if (!root) return base;
  const resolved = path.join(root, ...parts);
  fs.mkdirSync(parts.at(-1) === 'uploads' ? resolved : path.dirname(resolved), { recursive: true, mode: 0o700 });
  return resolved;
}

function encryptionKey() {
  const key = process.env.SELLER_TOKEN_KEY || '';
  if (!/^[A-Fa-f0-9]{64}$/.test(key)) throw new Error('Seller eBay connections are not configured.');
  return Buffer.from(key, 'hex');
}

function readRefreshToken() {
  const root = contexts.getStore()?.root;
  if (!root) return undefined;
  const target = path.join(root, 'ebay-connection.json');
  let record;
  try { record = JSON.parse(fs.readFileSync(target, 'utf8')); }
  catch (err) { if (err.code === 'ENOENT') return undefined; throw err; }
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(record.iv, 'base64'));
  decipher.setAAD(Buffer.from(path.basename(root)));
  decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(record.data, 'base64')), decipher.final()]).toString();
}

function saveRefreshToken(value) {
  const context = contexts.getStore();
  if (!context?.root || typeof value !== 'string' || !value) throw new Error('No valid seller connection.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(path.basename(context.root)));
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const target = path.join(context.root, 'ebay-connection.json');
  const temporary = `${target}.${crypto.randomUUID()}.tmp`;
  fs.mkdirSync(context.root, { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(temporary, JSON.stringify({
      iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64')
    }), { mode: 0o600, flag: 'wx' });
    fs.renameSync(temporary, target);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function removeConnection() {
  const root = contexts.getStore()?.root;
  if (root) fs.rmSync(path.join(root, 'ebay-connection.json'), { force: true });
}

function uploadPath(directory, reference) {
  if (typeof reference !== 'string') return null;
  const match = /^\/uploads\/((?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp))$/i.exec(reference);
  return match ? path.join(directory, match[1]) : null;
}

module.exports = { contexts, isHosted, isPreviewRoute, accountRoot, storePath, encryptionKey, readRefreshToken, saveRefreshToken, removeConnection, uploadPath };
