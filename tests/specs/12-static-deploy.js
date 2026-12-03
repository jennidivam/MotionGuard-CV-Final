'use strict';
// Criterion 12: static deploy readiness.
//  a) netlify.toml parses (python tomllib), publish = "public", no build command, no functions/redirect/proxy rules, no _headers duplicate, no package.json build step
//  b) every asset reachable from the HTML/JS import graph loads (200, right MIME) from the local static server with the netlify.toml headers
//  c) CSP + Permissions-Policy + nosniff + cache rules are served exactly as netlify.toml says
//  d) no inline script/style, no external src/href for scripts/styles/images/fonts, no network APIs in public/js
//  e) a whole session (4 pages, demo run, event saved, Stop, Reset) makes ZERO requests to non-localhost origins, no non-GET, no fetch/xhr/ping/beacon/websocket,
//     and (stricter) no request at all after the load phase while the app runs (blob:/data: URLs excluded).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { sel } = require('../lib/ui');
const { ROOT } = require('../lib/server');
const { pass, fail, sleep } = require('../lib/util');

const PUB = path.join(ROOT, 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');

function parseToml() {
  const out = execFileSync('python3', ['-I', '-c', 'import tomllib,json,sys; print(json.dumps(tomllib.load(open(sys.argv[1],"rb"))))', path.join(ROOT, 'netlify.toml')], { encoding: 'utf8' });
  return JSON.parse(out);
}

// Collect local asset URLs from HTML (src/href) and JS (static imports, new URL('./x', import.meta.url), importScripts, new Worker).
function crawl(entryPages) {
  const seen = new Set(), queue = [...entryPages], problems = [];
  const norm = (from, ref) => { if (/^(https?:)?\/\//.test(ref) || /^(data|blob|mailto|#)/.test(ref)) return null; const u = new URL(ref, 'http://x' + from); return u.pathname; };
  while (queue.length) {
    const f = queue.shift(); if (seen.has(f)) continue; seen.add(f);
    const file = path.join(PUB, f.replace(/^\//, ''));
    if (!fs.existsSync(file)) { problems.push('missing file for ' + f); continue; }
    const text = fs.readFileSync(file, 'utf8');
    const refs = [];
    if (f.endsWith('.html')) {
      for (const m of text.matchAll(/<(?:script|img|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) refs.push(m[1]);
    } else if (f.endsWith('.js')) {
      for (const m of text.matchAll(/(?:import|export)[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g)) refs.push(m[1] || m[2]);
      for (const m of text.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g)) refs.push(m[1]);
      for (const m of text.matchAll(/importScripts\(\s*['"]([^'"]+)['"]/g)) refs.push(m[1]);
    }
    for (const r of refs) { const n = norm(f, r); if (n && !n.endsWith('/')) queue.push(n); }
  }
  return [...seen];
}

module.exports = {
  id: '12', title: 'Static deploy readiness (assets, headers, toml, zero off-origin requests)', criterion: 12,
  async run({ origin }) {
    const bad = [], info = {};
    // a) config
    let toml;
    try { toml = parseToml(); } catch (e) { return fail('netlify.toml does not parse: ' + e.message); }
    if (toml.build?.publish !== 'public') bad.push('build.publish is not "public"');
    if (toml.build?.command) bad.push('build.command present: ' + toml.build.command);
    for (const k of ['functions', 'redirects', 'edge_functions', 'plugins']) if (toml[k]) bad.push(`netlify.toml has [${k}] (backend/proxy)`);
    if (fs.existsSync(path.join(PUB, '_headers'))) bad.push('public/_headers exists (decision: headers only in netlify.toml)');
    for (const f of ['package.json', 'public/package.json']) if (fs.existsSync(path.join(ROOT, f))) {
      const pj = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); if (pj.scripts?.build || pj.dependencies) bad.push(f + ' has a build script or dependencies');
    }
    const rules = Object.fromEntries((toml.headers || []).map((h) => [h.for, h.values]));
    info.headerRules = Object.keys(rules);
    for (const need of ['/*', '/vendor/*', '/js/*']) if (!rules[need]) bad.push('no [[headers]] for ' + need);
    // b) asset graph
    const assets = crawl(['/index.html', '/how-it-works.html', '/resources.html', '/privacy.html', '/js/cv-worker.js', '/js/cv-pipeline.js']);
    info.assets = assets.length;
    const mime = { '.html': /text\/html/, '.js': /javascript/, '.css': /text\/css/, '.svg': /image\/svg\+xml/ };
    const opencv = '/vendor/opencv-4.13.0/opencv.js';
    if (!fs.existsSync(path.join(PUB, opencv))) bad.push('opencv.js missing'); else assets.includes(opencv) || assets.push(opencv);
    const headersOf = {};
    for (const a of assets) {
      const r = await fetch(origin + a); headersOf[a] = r.headers;
      if (r.status !== 200) { bad.push(`${a} -> HTTP ${r.status}`); continue; }
      const re = mime[path.extname(a)]; if (re && !re.test(r.headers.get('content-type') || '')) bad.push(`${a}: content-type ${r.headers.get('content-type')}`);
      await r.arrayBuffer();
    }
    // c) headers
    const idx = headersOf['/index.html'];
    const wantCsp = rules['/*']?.['Content-Security-Policy'];
    if (idx.get('content-security-policy') !== wantCsp) bad.push('served CSP differs from netlify.toml');
    for (const d of ["default-src 'self'", "connect-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'none'", "base-uri 'none'"]) if (!(wantCsp || '').includes(d)) bad.push('CSP lacks ' + d);
    if (/https?:|\*/.test((wantCsp || '').replace(/'self'/g, ''))) bad.push('CSP names a remote origin or wildcard');
    if (!/camera=\(self\)/.test(idx.get('permissions-policy') || '') || !/microphone=\(\)/.test(idx.get('permissions-policy') || '')) bad.push('Permissions-Policy wrong: ' + idx.get('permissions-policy'));
    if (idx.get('x-content-type-options') !== 'nosniff') bad.push('nosniff missing');
    if (idx.get('referrer-policy') !== 'no-referrer') bad.push('Referrer-Policy: ' + idx.get('referrer-policy'));
    if (!/immutable/.test(headersOf[opencv].get('cache-control') || '')) bad.push('opencv.js not immutable: ' + headersOf[opencv].get('cache-control'));
    if (!/must-revalidate/.test(headersOf['/js/app.js'].get('cache-control') || '')) bad.push('/js/app.js cache-control: ' + headersOf['/js/app.js'].get('cache-control'));
    if ((await fetch(origin + '/nope.html')).status !== 404) bad.push('missing file did not 404');
    // d) static hygiene
    const htmlFiles = fs.readdirSync(PUB).filter((f) => f.endsWith('.html'));
    for (const f of htmlFiles) {
      const t = read(f);
      if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(t)) bad.push(f + ': inline <script>');
      if (/\sstyle="/i.test(t) || /<style[\s>]/i.test(t)) bad.push(f + ': inline style');
      if (/\son[a-z]+="/i.test(t)) bad.push(f + ': inline event handler');
      for (const m of t.matchAll(/<(script|link|img|iframe|source|video|audio)\b[^>]*?(?:src|href)="(https?:)?\/\/[^"]+"/gi)) bad.push(`${f}: external resource ${m[0].slice(0, 80)}`);
    }
    const jsFiles = fs.readdirSync(path.join(PUB, 'js')).filter((f) => f.endsWith('.js'));
    const net = /\b(fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon)/;
    for (const f of jsFiles) {
      const t = read('js/' + f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const m = t.match(net); if (m) bad.push(`js/${f}: network API ${m[1]}`);
      if (/@import\s+url\(|fonts\.googleapis|<script src="http/.test(t)) bad.push(`js/${f}: remote import`);
    }
    // e) whole-session network recording
    const browser = await launch();
    try {
      const { page, rec } = await A.openApp(browser, origin);
      rec.setPhase('active');
      await A.recordEvents(page, 1);
      await page.click(sel.reset); await page.click(sel.confirmOk);
      await sleep(1000);
      await A.startCamera(page); await sleep(2000); await A.stop(page);
      for (const p of ['how-it-works.html', 'resources.html', 'privacy.html']) { rec.setPhase('load'); await page.goto(origin + '/' + p); await sleep(300); }
      const all = rec.requests;
      info.requests = all.length;
      const off = all.filter((r) => r.offOrigin); if (off.length) bad.push('off-origin requests: ' + off.map((r) => r.url).join(', '));
      const nonGet = all.filter((r) => r.method !== 'GET'); if (nonGet.length) bad.push('non-GET: ' + nonGet.map((r) => r.method + ' ' + r.url).join(', '));
      const dyn = all.filter((r) => ['fetch', 'xhr', 'ping', 'eventsource', 'websocket'].includes(r.type)); if (dyn.length) bad.push('dynamic requests: ' + dyn.map((r) => r.type + ' ' + r.url).join(', '));
      const active = all.filter((r) => r.phase === 'active' && !/^(blob|data):/.test(r.url));
      info.activePhaseRequests = active.map((r) => `${r.type} ${r.url}`);
      if (active.length) bad.push('requests after load while the app ran: ' + active.map((r) => r.url).join(', '));
      const csp = await rec.cspViolations(page);
      if (csp.length || rec.cspConsole.length) bad.push('CSP violations: ' + csp.concat(rec.cspConsole).join(' | '));
      if (rec.consoleErrors.length || rec.pageErrors.length) bad.push('errors: ' + rec.consoleErrors.concat(rec.pageErrors).join(' | '));
    } finally { await browser.close(); }
    return bad.length ? fail(bad.join(' ;; '), info) : pass(info);
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
