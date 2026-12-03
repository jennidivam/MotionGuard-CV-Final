'use strict';
// Criterion 6: motion events + snapshots are stored in IndexedDB (read raw from the page context, not through db.js).
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { sel } = require('../lib/ui');
const { pass, fail, until } = require('../lib/util');

module.exports = {
  id: '06', title: 'Events + JPEG snapshots stored in IndexedDB', criterion: 6,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { page, rec } = await A.openApp(browser, origin);
      await A.recordEvents(page, 1);
      const db = await A.rawDb(page);
      if (!db.exists) return fail('database motionguard does not exist');
      const bad = [];
      if (db.version !== 1) bad.push('version ' + db.version);
      if (JSON.stringify(db.stores) !== '["events","settings","snapshots"]') bad.push('stores ' + db.stores);
      if (!db.eventIndexes.includes('by_startedAt')) bad.push('missing index by_startedAt');
      if (db.events.length < 1) bad.push('no events');
      for (const e of db.events) {
        if (!(e.endedAt >= e.startedAt && e.peakRatio > 0 && e.boxCount >= 1 && e.boxes.length >= 1)) bad.push('event fields: ' + JSON.stringify(e));
        for (const b of e.boxes) if (!(b.w > 0 && b.h > 0 && b.x >= 0 && b.y >= 0 && b.x + b.w <= e.frameSize.w + 1 && b.y + b.h <= e.frameSize.h + 1)) bad.push('box outside frame: ' + JSON.stringify([b, e.frameSize]));
        const snap = db.snapshots.find((s) => s.eventId === e.id);
        if (e.hasSnapshot !== Boolean(snap)) bad.push(`event ${e.id}: hasSnapshot=${e.hasSnapshot} but snapshot ${snap ? 'exists' : 'missing'}`);
        if (snap && !(snap.isBlob && snap.type === 'image/jpeg' && snap.size > 500 && snap.size === snap.bytes)) bad.push('snapshot not a JPEG blob: ' + JSON.stringify(snap));
      }
      if (db.snapshots.length > db.events.length) bad.push('orphan snapshots');
      // UI mirrors the DB and the thumbnail really decodes
      const ui = await page.evaluate((q) => ({ items: document.querySelectorAll(q.eventItem).length, saved: document.querySelector(q.countSaved).textContent }), sel);
      if (ui.items !== db.events.length) bad.push(`timeline shows ${ui.items} items, DB has ${db.events.length}`);
      await page.locator(sel.eventItem).first().scrollIntoViewIfNeeded();
      const decoded = await until(() => page.evaluate((q) => { const i = document.querySelector(q + ' img'); return i && i.complete && i.naturalWidth > 0 ? i.naturalWidth : 0; }, sel.eventItem), { timeout: 8000, what: 'thumbnail decoded' }).catch(() => 0);
      if (!decoded) bad.push('thumbnail <img> did not load');
      if (rec.consoleErrors.length || rec.pageErrors.length) bad.push('errors: ' + rec.consoleErrors.concat(rec.pageErrors).join(' | '));
      if (bad.length) return fail(bad.join(' ;; '), { db, ui });
      return pass({ events: db.events.length, snapshots: db.snapshots.length, first: db.events[0], snapshot: db.snapshots[0], ui, thumbWidth: decoded });
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
