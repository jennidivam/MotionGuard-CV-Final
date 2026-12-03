// Privacy test: MotionGuard must never send data. Records every request (page + workers) and fails on:
//   1. any off-origin request,
//   2. any non-GET request (POST/PUT/... could carry data),
//   3. any fetch / xhr / eventsource / ping / beacon request (the app loads static files only),
//   4. any WebSocket,
//   5. ANY request during the "active" phase (after load settled, while the app is being used).
// Run:  BASE_URL=http://127.0.0.1:8080/ PAGE=index.html node no-network.test.js
const { chromium } = require('playwright');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8080/';
const PAGE = process.env.PAGE || 'index.html';
const ACTIVE_MS = Number(process.env.ACTIVE_MS || 3000);
const FORBIDDEN_TYPES = new Set(['fetch', 'xhr', 'eventsource', 'ping', 'websocket']);

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const origin = new URL(BASE_URL).origin;
  const log = [];          // { phase, method, type, url }
  let phase = 'load';

  // context-level listener also receives requests issued by dedicated workers
  context.on('request', (r) => log.push({ phase, method: r.method(), type: r.resourceType(), url: r.url() }));
  page.on('websocket', (ws) => log.push({ phase, method: 'WS', type: 'websocket', url: ws.url() }));

  try {
    await page.goto(new URL(PAGE, BASE_URL).href, { waitUntil: 'load' });
    // Let late static loads (worker scripts, opencv.js) finish; a hanging leak must not hang the test.
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => log.push(
      { phase, method: '-', type: 'note', url: `${origin}/#network-never-idle` }));
    phase = 'active';
    // In the real app: click Start Camera here, let detection run, save an event, click Stop.
    await page.waitForTimeout(ACTIVE_MS);
  } finally {
    await browser.close();
  }

  const violations = log.filter((r) =>
    new URL(r.url).origin !== origin ||
    r.method !== 'GET' ||
    FORBIDDEN_TYPES.has(r.type) ||
    r.phase === 'active');

  const reqs = log.filter(r => r.type !== 'note');
  console.log(`requests: ${reqs.length} (load: ${reqs.filter(r => r.phase === 'load').length}, active: ${reqs.filter(r => r.phase === 'active').length})`);
  if (violations.length) {
    console.error('FAIL no-network:');
    for (const v of violations) console.error(`  [${v.phase}] ${v.method} ${v.type} ${v.url}`);
    process.exitCode = 1;
  } else {
    console.log('PASS no-network');
  }
})();
