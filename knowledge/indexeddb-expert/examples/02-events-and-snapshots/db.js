// Minimal MotionGuard-style event library (a sketch of public/js/db.js, not the real file).
const DB_NAME = 'mg-ex02', DB_VERSION = 1;
let dbPromise = null;

export function openDB() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (e.oldVersion < 1) {
        db.createObjectStore('events', { keyPath: 'id', autoIncrement: true }).createIndex('by_startedAt', 'startedAt');
        db.createObjectStore('snapshots', { keyPath: 'eventId' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };   // never block another tab's upgrade
      db.onclose = () => { dbPromise = null; };                       // unexpected close: reopen lazily
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

// Resolves when the transaction commits, rejects when it aborts.
export const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
});

// Event + JPEG in ONE readwrite transaction: both are stored or neither is.
// The Blob must already exist; never await toBlob() inside the transaction.
export async function saveEvent(meta, jpegBlob) {
  const db = await openDB();
  const tx = db.transaction(['events', 'snapshots'], 'readwrite');
  let id;
  tx.objectStore('events').add(meta).onsuccess = (e) => {
    id = e.target.result;
    if (jpegBlob) tx.objectStore('snapshots').put({ eventId: id, blob: jpegBlob });
  };
  await done(tx);          // only now is it durable
  return id;
}

// Newest first, `limit` at a time; pass the last startedAt shown as `before` for the next page.
export async function listEvents({ before = Infinity, limit = 50 } = {}) {
  const db = await openDB();
  const range = before === Infinity ? null : IDBKeyRange.upperBound(before, true);
  const req = db.transaction('events').objectStore('events').index('by_startedAt').openCursor(range, 'prev');
  const rows = [];
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      const c = req.result;
      if (!c || rows.length >= limit) return resolve(rows);
      rows.push(c.value); c.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

// Caller must URL.revokeObjectURL() the result when the <img> is removed.
export async function getSnapshotURL(eventId) {
  const db = await openDB();
  const req = db.transaction('snapshots').objectStore('snapshots').get(eventId);
  const rec = await new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  return rec ? URL.createObjectURL(rec.blob) : null;
}

export async function deleteAllEvents() {
  const db = await openDB();
  const tx = db.transaction(['events', 'snapshots'], 'readwrite');
  tx.objectStore('events').clear(); tx.objectStore('snapshots').clear();
  await done(tx);
}

export async function count(store) {
  const db = await openDB();
  const req = db.transaction(store).objectStore(store).count();
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}
