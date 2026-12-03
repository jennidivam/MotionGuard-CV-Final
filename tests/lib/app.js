'use strict';
// Helpers that drive the real app (public/index.html) through its stable ids (lib/ui.js).
const { newSession } = require('./browser');
const { sel } = require('./ui');
const { until } = require('./util');

async function openApp(browser, origin, opts = {}) {
  const s = await newSession(browser, origin, opts);
  await s.page.goto(origin + '/index.html', { waitUntil: 'load' });
  await waitReady(s.page);
  return s;
}
/** Start buttons become aria-disabled="false" only after the worker posted `ready`. */
const waitReady = (page, timeout = 30000) =>
  page.waitForSelector(`${sel.start}[aria-disabled="false"]`, { timeout });

async function startDemo(page) {
  await page.click(sel.demo);
  await page.waitForSelector(sel.stop, { state: 'visible', timeout: 15000 });
}
async function startCamera(page) {
  await page.click(sel.start);
  await page.waitForSelector(sel.stop, { state: 'visible', timeout: 15000 });
}
async function stop(page) {
  await page.click(sel.stop);
  await page.waitForSelector(sel.stop, { state: 'hidden', timeout: 10000 });
}
/** Number of non-transparent pixels on the overlay canvas (the drawn boxes). */
const overlayPixels = (page) => page.evaluate((q) => {
  const c = document.querySelector(q); if (!c || !c.width || !c.height) return -1;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
}, sel.overlay);
const motionState = (page) => page.evaluate((q) => document.querySelector(q).dataset.state, sel.motion);
const savedCount = (page) => page.evaluate((q) => Number(document.querySelector(q).textContent), sel.countSaved);

/** Raw IndexedDB read (no db.js), same idea as knowledge/qa-tester/examples/03-indexeddb-assert. */
const rawDb = (page) => page.evaluate(async () => {
  const dbs = await indexedDB.databases();
  if (!dbs.some((d) => d.name === 'motionguard')) return { exists: false };
  const db = await new Promise((res, rej) => { const r = indexedDB.open('motionguard'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const p = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const out = { exists: true, version: db.version, stores: [...db.objectStoreNames].sort() };
  const tx = db.transaction(['events', 'snapshots', 'settings'], 'readonly');
  out.eventIndexes = [...tx.objectStore('events').indexNames];
  const events = await p(tx.objectStore('events').getAll());
  const snaps = await p(tx.objectStore('snapshots').getAll());
  out.events = events.map((e) => ({ id: e.id, startedAt: e.startedAt, endedAt: e.endedAt, peakRatio: e.peakRatio, boxCount: e.boxCount,
    boxes: e.boxes, frameSize: e.frameSize, hasSnapshot: e.hasSnapshot, settingsSnapshot: e.settingsSnapshot }));
  out.snapshots = snaps.map((s) => ({ eventId: s.eventId, isBlob: s.blob instanceof Blob, type: s.blob && s.blob.type, size: s.blob && s.blob.size, bytes: s.bytes, width: s.width, height: s.height }));
  out.settings = (await p(tx.objectStore('settings').getAll())).map((r) => r.key);
  db.close();
  return out;
});

/** Run the demo until at least `n` events are saved (the recorder ends an event 1.5 s after the last box; Stop flushes it). */
async function recordEvents(page, n = 1, timeoutMs = 45000) {
  await startDemo(page);
  try { await until(async () => (await savedCount(page)) >= n, { timeout: timeoutMs, every: 500, what: `${n} saved event(s)` }); }
  finally { await stop(page); }
  // Stop flushes a running event: give the async save a moment
  await until(async () => (await savedCount(page)) >= n, { timeout: 8000, every: 250, what: 'event saved after Stop' });
}

module.exports = { openApp, waitReady, startDemo, startCamera, stop, overlayPixels, motionState, savedCount, rawDb, recordEvents };
