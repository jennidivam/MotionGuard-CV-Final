'use strict';
// Chromium with the fake camera, plus a recorder for requests, console errors and CSP violations.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./server');

const FAKE_CAMERA_ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];

function launch(extraArgs = []) {
  return chromium.launch({ args: [...FAKE_CAMERA_ARGS, ...extraArgs] });
}

/** Spy installed before any page script: counts getUserMedia calls, keeps the streams, collects CSP events. */
const INIT_SCRIPT = () => {
  window.__gum = { calls: 0, streams: [] };
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) =>
    window.__csp.push(`${e.violatedDirective} blocked ${e.blockedURI} (${e.sourceFile || ''}:${e.lineNumber || 0})`));
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) {
    const orig = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      window.__gum.calls++;
      const s = await orig(c);
      window.__gum.streams.push(s);
      return s;
    };
  }
};

/**
 * Opens a context with the recorder attached.
 * rec.requests: [{phase, method, url, type, offOrigin}]; rec.consoleErrors; rec.pageErrors; rec.setPhase(p)
 */
async function newSession(browser, origin, { camera = true, viewport = { width: 1280, height: 800 } } = {}) {
  const context = await browser.newContext({ viewport });
  if (camera) await context.grantPermissions(['camera'], { origin });
  await context.addInitScript(INIT_SCRIPT);
  const rec = { phase: 'load', requests: [], consoleErrors: [], pageErrors: [], cspConsole: [] };
  rec.setPhase = (p) => { rec.phase = p; };
  context.on('request', (r) => {
    let off = true;
    try { off = new URL(r.url()).origin !== origin && !/^(data|blob):/.test(r.url()); } catch { /* keep true */ }
    rec.requests.push({ phase: rec.phase, method: r.method(), url: r.url(), type: r.resourceType(), offOrigin: off });
  });
  const onPage = (page) => {
    page.on('console', (m) => {
      const text = m.text();
      if (m.type() === 'error') rec.consoleErrors.push(text);
      if (/Content Security Policy|Refused to/i.test(text)) rec.cspConsole.push(text);
    });
    page.on('pageerror', (e) => rec.pageErrors.push(String(e && e.message || e)));
    page.on('websocket', (ws) => rec.requests.push({ phase: rec.phase, method: 'WS', url: ws.url(), type: 'websocket', offOrigin: true }));
  };
  context.on('page', onPage);
  const page = await context.newPage();
  rec.cspViolations = async (pg = page) => pg.evaluate(() => window.__csp || []).catch(() => []);
  return { context, page, rec };
}

/** Headers the real server sends for any path (the `/*` rules), used to serve fixtures under the real CSP. */
async function realHeaders(origin) {
  const res = await fetch(origin + '/__probe__'); // 404 still carries the /* headers (serve-local.py)
  const h = {};
  for (const k of ['content-security-policy', 'permissions-policy', 'referrer-policy', 'x-content-type-options', 'x-frame-options']) {
    const v = res.headers.get(k); if (v) h[k] = v;
  }
  return h;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };

/**
 * Serves tests/fixtures/* at <origin>/__fx/* through page.route (same origin, same CSP as the app),
 * so test pages stay OUT of public/ and can import the real /js/*.js modules.
 */
async function mountFixtures(context, origin) {
  const headers = await realHeaders(origin);
  const dir = path.join(ROOT, 'tests', 'fixtures');
  await context.route(origin + '/__fx/**', (route) => {
    const name = path.basename(new URL(route.request().url()).pathname);
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, headers, body: 'no fixture' });
    route.fulfill({ status: 200, headers: { ...headers, 'content-type': MIME[path.extname(file)] || 'text/plain' }, body: fs.readFileSync(file) });
  });
}

module.exports = { launch, newSession, mountFixtures, realHeaders, FAKE_CAMERA_ARGS };
