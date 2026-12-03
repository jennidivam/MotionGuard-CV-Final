// QA fixture: exposes the real /js/db.js module plus small helpers to the test page context.
import * as DBM from '/js/db.js';
window.DBM = DBM;
window.QAdb = {
  jpeg(w = 64, h = 48, color = '#c33') {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h);
    return new Promise((res) => c.toBlob((b) => res({ blob: b, width: w, height: h }), 'image/jpeg', 0.8));
  },
  meta(t, extra = {}) {
    return { startedAt: t, endedAt: t + 1500, peakRatio: 0.05, boxCount: 1, boxes: [{ x: 1, y: 2, w: 3, h: 4 }],
      frameSize: { w: 320, h: 180 }, settingsSnapshot: { threshold: 25 }, note: '', ...extra };
  },
  // Raw read of the database without db.js (what DevTools would show).
  async raw() {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('motionguard'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const p = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const out = { version: db.version, stores: [...db.objectStoreNames].sort() };
    if (out.stores.includes('events')) {
      const tx = db.transaction(['events', 'snapshots', 'settings'], 'readonly');
      out.eventIndexes = [...tx.objectStore('events').indexNames];
      out.events = await p(tx.objectStore('events').count());
      out.snapshots = await p(tx.objectStore('snapshots').count());
      out.settings = await p(tx.objectStore('settings').count());
    }
    db.close();
    return out;
  },
  async exists() { return (await indexedDB.databases()).some((d) => d.name === 'motionguard'); },
};
document.getElementById('status').textContent = 'ready';
