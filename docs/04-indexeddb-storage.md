# 04 · Local Event Library with IndexedDB

MotionGuard stores **motion events, timestamps, snapshot images (as `Blob`s) and user settings** in an IndexedDB database on the user's own device. Nothing is uploaded.

---

## 1. Key facts from MDN

Sources: [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB) · [IDBTransaction](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction)

* `indexedDB.open(name, version)`: *"The version of the database determines the database schema."* A new DB, or a higher version, fires **`upgradeneeded`**. *"`onupgradeneeded` is the only place where you can alter the structure of the database"* (create/delete object stores and indexes).
* Changing an existing store's `keyPath` means deleting and recreating it, *"this will delete the information in the object store!"*
* **Key generator:** `{ autoIncrement: true }`. The counter *"never decreases"*, even after deletes or `clear()`.
* **Transaction modes:** `readonly`, `readwrite`, `versionchange` (the last only through `open()` with a higher version).
* **Transaction lifetime:** *"Transactions are tied very closely to the event loop. If you make a transaction and return to the event loop without using it then the transaction will become inactive."* A transaction *"will automatically commit when all outstanding requests have been satisfied and no new requests have been made."* Placing a request on an inactive transaction throws `TransactionInactiveError`.
  ⇒ **Never `await` a non-IndexedDB promise (e.g. `canvas.toBlob`, `fetch`, a timer) in the middle of a transaction.** Prepare the Blob first, then open the transaction.
* **Errors bubble** request → transaction → database. *"The default behavior of an error is to abort the transaction in which it occurred"* unless you call `event.preventDefault()`/`stopPropagation()` and handle it. Aborts fire `abort` on the transaction; success fires `complete`.
* **Blocked upgrades:** when `open()` asks for a higher version while another tab still has the DB open, those connections get **`versionchange`** and the new request gets **`blocked`** *"until they are closed or reloaded"* ([blocked event](https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event), [versionchange event](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event)). The fix is for old tabs to call `db.close()` in `onversionchange`.
* **Unexpected close:** if the browser deletes the DB or shuts down, open transactions are aborted with `AbortError` and `IDBDatabase` fires `close`.
* **Don't save in `unload`:** transactions started in unload handlers are aborted before they run. Save each event **as it happens**.
* Values are stored with the **structured clone** algorithm, so `Blob`s, `Date`s, arrays and plain objects can be stored directly.

## 2. Schema (version 1)

| Store | Key | Value | Indexes |
|---|---|---|---|
| `events` | `id` (autoIncrement) | `{ id, startedAt: number (ms epoch), endedAt, peakRatio, boxCount, boxes:[{x,y,w,h}], frameSize:{w,h}, settingsSnapshot, hasSnapshot, note }` | `by_startedAt` (`startedAt`) |
| `snapshots` | `eventId` | `{ eventId, blob: Blob (image/jpeg), width, height, bytes }` | n/a |
| `settings` | `key` | `{ key, value }`, e.g. `sensitivity`, `minArea`, `cooldownSec`, `saveSnapshots` (no `retentionDays` in v1) | n/a |

**Design choice: separate `snapshots` store.** Listing 500 events then only reads small metadata records. JPEG Blobs (tens of KB each) are fetched only when a thumbnail scrolls into view or an event is opened.

**Timestamps:** store `Date.now()` numbers (UTC ms), which sort and index cleanly. Format for display with `Intl.DateTimeFormat` in the user's locale.

## 3. Opening with versioned migrations

```js
// db.js
const DB_NAME = 'motionguard';
const DB_VERSION = 2;                         // ILLUSTRATIVE v2 migration; shipped MotionGuard is DB_VERSION 1 with no by_peakRatio. Bump when the schema changes

export function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) return reject(new Error('IndexedDB is not available in this browser/mode.'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;              // the versionchange transaction
      // Fall-through migrations: each block upgrades by one version.
      switch (event.oldVersion) {
        case 0: {                              // fresh install → v1
          const events = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
          events.createIndex('by_startedAt', 'startedAt');
          db.createObjectStore('snapshots', { keyPath: 'eventId' });
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        // falls through
        case 1: {                              // v1 → v2 (hypothetical, not implemented): add an index on peakRatio
          tx.objectStore('events').createIndex('by_peakRatio', 'peakRatio');
        }
      }
    };

    req.onblocked = () => {
      // Another MotionGuard tab still has the old version open.
      showBanner('Please close other MotionGuard tabs to finish updating the event library.');
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {             // a newer tab wants to upgrade
        db.close();
        showBanner('MotionGuard was updated in another tab. Reload this tab.');
      };
      db.onclose = () => showBanner('The event library was closed unexpectedly (storage cleared?).');
      resolve(db);
    };
    req.onerror = () => reject(req.error);     // e.g. VersionError if code is older than the DB
  });
}

// Small helper: turn a transaction into a promise that settles on complete/abort.
export function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
    tx.onerror = () => {};                     // let it bubble to onabort
  });
}
const p = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
```

## 4. Saving an event with its snapshot, atomically

```js
export async function saveEvent(db, meta, snapshotCanvas) {
  // 1) Create the Blob BEFORE opening the transaction (toBlob is async, not IDB).
  const blob = meta.saveSnapshot
    ? await new Promise(r => snapshotCanvas.toBlob(r, 'image/jpeg', 0.8))
    : null;

  // 2) One readwrite transaction across both stores = both saved or neither.
  const tx = db.transaction(['events', 'snapshots'], 'readwrite');
  const events = tx.objectStore('events');
  const addReq = events.add({ ...meta, hasSnapshot: !!blob });
  addReq.onsuccess = () => {
    if (blob) tx.objectStore('snapshots').put({
      eventId: addReq.result, blob, width: snapshotCanvas.width, height: snapshotCanvas.height, bytes: blob.size
    });
  };
  try {
    await done(tx);
    return addReq.result;                         // new event id
  } catch (err) {
    if (err.name === 'QuotaExceededError') {
      await pruneOldest(db, 50);                  // free space, then let the user know
      showBanner('Storage is full. Oldest events were removed. Consider deleting old events or turning snapshots off.');
    }
    throw err;
  }
}
```

## 5. Reading history (newest first, paginated)

```js
export async function listEvents(db, { limit = 50, before = Infinity } = {}) {
  const tx = db.transaction('events', 'readonly');
  const idx = tx.objectStore('events').index('by_startedAt');
  const range = before === Infinity ? null : IDBKeyRange.upperBound(before, true);
  const out = [];
  await new Promise((resolve, reject) => {
    const cur = idx.openCursor(range, 'prev');      // descending by time
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c || out.length >= limit) return resolve();
      out.push(c.value); c.continue();
    };
    cur.onerror = () => reject(cur.error);
  });
  return out;
}

export async function getSnapshotURL(db, eventId) {
  const rec = await p(db.transaction('snapshots').objectStore('snapshots').get(eventId));
  return rec ? URL.createObjectURL(rec.blob) : null;   // caller must URL.revokeObjectURL() later
}
```

**Revoke object URLs** when a thumbnail is removed from the DOM, otherwise the Blob stays in memory.

## 6. Deleting, retention and "Delete all"

```js
export async function deleteEvent(db, id) {
  const tx = db.transaction(['events', 'snapshots'], 'readwrite');
  tx.objectStore('events').delete(id);
  tx.objectStore('snapshots').delete(id);
  return done(tx);
}

export async function pruneOlderThan(db, days) {
  const cutoff = Date.now() - days * 864e5;
  const tx = db.transaction(['events', 'snapshots'], 'readwrite');
  const idx = tx.objectStore('events').index('by_startedAt');
  idx.openCursor(IDBKeyRange.upperBound(cutoff)).onsuccess = (e) => {
    const c = e.target.result; if (!c) return;
    tx.objectStore('snapshots').delete(c.value.id);
    c.delete(); c.continue();
  };
  return done(tx);
}

export async function pruneOldest(db, count) {   // used when the quota is hit
  const tx = db.transaction(['events', 'snapshots'], 'readwrite');
  let n = 0;
  tx.objectStore('events').index('by_startedAt').openCursor().onsuccess = (e) => {
    const c = e.target.result; if (!c || n++ >= count) return;
    tx.objectStore('snapshots').delete(c.value.id);
    c.delete(); c.continue();
  };
  return done(tx);
}

export function deleteEverything() {          // the "Delete all my data" button
  return new Promise((res, rej) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => res(); r.onerror = () => rej(r.error);
    r.onblocked = () => showBanner('Close other MotionGuard tabs to finish deleting.');
  });
}
```

Optional, not in v1 (Design choice): a retention setting could run `pruneOlderThan(db, days)` at startup. v1 has no automatic retention; users delete per event, toggle snapshots, or Reset app data. Offer **Export** (download a JSON/ZIP created in the browser) before deleting if desired. That is still local-only.

## 7. Settings

```js
export const getSetting = async (db, key, fallback) =>
  (await p(db.transaction('settings').objectStore('settings').get(key)))?.value ?? fallback;
export const setSetting = (db, key, value) => {
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key, value });
  return done(tx);
};
```

## 8. Storage limits and eviction

Source: [Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

* Data is **per origin** (e.g. `https://motionguard.netlify.app`). A new Netlify subdomain or custom domain = a new, empty library.
* **Best-effort by default.** Persistent only via `navigator.storage.persist()`. Firefox prompts the user. *"Safari and most Chromium-based browsers … automatically approve or deny … and do not show any prompts."*
* **Quotas:** Chromium allows an origin up to **60 % of total disk**. Firefox best-effort is the smaller of **10 % of disk or 10 GiB** (persistent: 50 %, max 8 TiB). Safari browser apps are ~**60 %**, embedded WebViews ~15 %.
* **Over quota:** writes fail with **`QuotaExceededError`**. *"Wrap JavaScript that writes to browser storage within try...catch blocks."*
* **Eviction:** under storage pressure browsers delete best-effort data from the **least recently used** origins first. **Safari may proactively evict** data of origins that aren't used regularly. **Private/Incognito** mode may use other quotas and usually deletes data when the session ends.
* `navigator.storage.estimate()` returns `{usage, quota}` (estimates, padded for cross-origin data).

```js
async function storageReport() {
  const { usage = 0, quota = 0 } = await navigator.storage?.estimate?.() ?? {};
  const persisted = await navigator.storage?.persisted?.();
  return { usedMB: usage / 2**20, quotaMB: quota / 2**20, persisted };
}
// Ask only after a user action (e.g. ticking "Keep my event library"), never on page load.
async function requestPersistence() { return navigator.storage?.persist?.() ?? false; }
```

**Budget example (design estimate):** a 640×480 JPEG at quality 0.8 is typically 30–80 KB. 1,000 events ≈ 30–80 MB, well within quota, but worth a configurable cap (e.g. keep the newest 500 or 30 days).

## 9. Error-handling summary

| Error | Where | Handling |
|---|---|---|
| `VersionError` | `open()` with a lower version than stored | Code is older than data. Ask the user to hard-reload |
| `blocked` event | `open()` upgrade / `deleteDatabase()` | Banner: close other tabs |
| `QuotaExceededError` | `add`/`put` → transaction abort | Prune oldest, inform user, offer lower quality or deleting old events |
| `ConstraintError` | `add` with an existing key | Use `put`, or check first |
| `TransactionInactiveError` | Request after an `await` | Restructure: prepare data first, then one transaction |
| `AbortError` / `close` | Storage cleared, browser shutdown | Reopen DB, inform user |
| `InvalidStateError` | Using a closed DB | Reopen |
| IndexedDB unavailable | Some private modes / restrictive settings | Run detection-only mode, explain events won't be saved |

## Sources

* MDN, IndexedDB API: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
* MDN, Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
* MDN, IDBTransaction: https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction
* MDN, blocked event: https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
* MDN, versionchange event: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
* MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
* MDN, HTMLCanvasElement.toBlob(): https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
* Chrome DevTools, IndexedDB: https://developer.chrome.com/docs/devtools/storage/indexeddb
