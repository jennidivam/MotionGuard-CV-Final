// IndexedDB assertions: schema matches the contract, event + snapshot saved together, snapshot is a JPEG Blob,
// data survives a reload, and "Delete all data" (deleteDatabase) really empties the library.
// Run:  BASE_URL=http://127.0.0.1:8080/ node indexeddb-assert.test.js
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8080/';

// Runs inside the page: open the DB without a version (= current version) and describe it.
async function inspect() {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('motionguard');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const p = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  const out = { version: db.version, stores: [...db.objectStoreNames] };
  if (out.stores.includes('events')) {
    const tx = db.transaction(['events', 'snapshots'], 'readonly');
    const events = tx.objectStore('events');
    out.eventIndexes = [...events.indexNames];
    out.eventCount = await p(events.count());
    out.snapshotCount = await p(tx.objectStore('snapshots').count());
    const first = await p(events.openCursor());
    if (first) {
      const snap = await p(tx.objectStore('snapshots').get(first.value.id));
      out.snapshot = snap && { isBlob: snap.blob instanceof Blob, type: snap.blob.type, size: snap.blob.size, bytes: snap.bytes };
    }
  }
  db.close();
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  try {
    await page.goto(BASE_URL);
    await page.getByRole('status').filter({ hasText: 'Seeded' }).waitFor();

    const a = await page.evaluate(inspect);
    assert.equal(a.version, 1);
    assert.deepEqual(a.stores.sort(), ['events', 'settings', 'snapshots']);
    assert.deepEqual(a.eventIndexes, ['by_startedAt']);
    assert.equal(a.eventCount, a.snapshotCount, 'every event has its snapshot (one transaction)');
    assert.ok(a.snapshot.isBlob && a.snapshot.type === 'image/jpeg' && a.snapshot.size === a.snapshot.bytes);

    // Persistence: open a same-origin page that has no seeding script; the record must still be there.
    await page.goto(new URL('blank.html', BASE_URL).href);
    const b = await page.evaluate(inspect);
    assert.equal(b.eventCount, a.eventCount, 'data survives navigation/reload');

    // Reset / recovery: delete the whole database, as the "Delete all data" button does.
    const deleted = await page.evaluate(() => new Promise((res) => {
      const r = indexedDB.deleteDatabase('motionguard');
      r.onsuccess = () => res('deleted'); r.onerror = () => res('error'); r.onblocked = () => res('blocked');
    }));
    assert.equal(deleted, 'deleted');
    const dbs = await page.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
    assert.ok(!dbs.includes('motionguard'), 'database gone after delete');

    console.log('PASS indexeddb-assert', JSON.stringify(a));
  } catch (err) {
    console.error('FAIL indexeddb-assert:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
