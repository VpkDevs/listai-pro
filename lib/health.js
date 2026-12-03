'use strict';

const { promises: fs } = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

// Atomic app storage relies on being able to create, rename, and remove files.
// Use a unique, private directory per probe, even across process replicas.
async function checkStorage(directory) {
  let probe;
  try {
    probe = await fs.mkdtemp(path.join(directory, '.readiness-'));
    await fs.writeFile(path.join(probe, 'write'), 'ok', { flag: 'wx', mode: 0o600 });
    await fs.rename(path.join(probe, 'write'), path.join(probe, 'renamed'));
  } finally {
    if (probe) await fs.rm(probe, { recursive: true, force: true });
  }
}

function createReadinessProbe(directories, { ttlMs = 2000, timeoutMs = 1000 } = {}) {
  let cached;
  let inFlight;
  let deadline = 0;

  return async () => {
    if (inFlight) {
      // Stop waiting when storage stops responding. Do not spawn more work
      // until the original filesystem operations settle.
      return Date.now() >= deadline ? false : inFlight.response;
    }
    if (cached && Date.now() < cached.until) return cached.ok;

    deadline = Date.now() + timeoutMs;
    const current = {};
    inFlight = current;
    let timer;
    current.response = new Promise(resolve => {
      timer = setTimeout(() => resolve(false), timeoutMs);
      timer.unref();
      Promise.allSettled(directories.map(checkStorage)).then(results => {
        const ok = results.every(result => result.status === 'fulfilled');
        clearTimeout(timer);
        cached = { ok, until: Date.now() + ttlMs };
        inFlight = undefined;
        resolve(ok);
      });
    });
    return current.response;
  };
}

function writeHealth(res, method, ok) {
  const body = JSON.stringify({ status: ok ? 'ok' : 'unavailable', timestamp: new Date().toISOString(), version });
  res.writeHead(ok ? 200 : 503, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(method === 'HEAD' ? undefined : body);
}

module.exports = { createReadinessProbe, writeHealth };
