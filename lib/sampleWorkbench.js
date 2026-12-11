'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'public', 'sample');
const assets = new Map([
  ['/try', ['index.html', 'text/html']],
  ['/try/workbench.css', ['workbench.css', 'text/css']],
  ['/try/workbench.js', ['workbench.js', 'text/javascript']],
  ['/try/cup-front.svg', ['cup-front.svg', 'image/svg+xml']],
  ['/try/cup-top.svg', ['cup-top.svg', 'image/svg+xml']]
]);

// Serve the sample before authentication. Only these fixed, public files are
// reachable here; the workbench never calls an API or reads any seller state.
function serveSampleWorkbench(req, res, pathname) {
  const entry = assets.get(pathname);
  if (!entry) return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
    res.end();
    return true;
  }
  const [filename, type] = entry;
  let content;
  try {
    content = fs.readFileSync(path.join(root, filename));
  } catch {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : 'The sample workbench is temporarily unavailable.');
    return true;
  }
  res.writeHead(200, {
    'Content-Type': type + '; charset=utf-8',
    'Content-Length': content.length,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
  });
  res.end(req.method === 'HEAD' ? undefined : content);
  return true;
}

module.exports = { serveSampleWorkbench };
