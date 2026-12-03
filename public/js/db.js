// MotionGuard local event library (IndexedDB). Contract C, build-brief v1.
// ES module, no dependencies, no network, no user-facing strings (callers map `err.code` to copy).
// Every record stays on this device. Only this file opens IndexedDB.

const DB_NAME = 'motionguard';
const DB_VERSION = 1; // Never lower. Add a `case` to upgrade() and bump this to change the schema.

/**
 * Error thrown/rejected by every function in this module. `code` is the DOMException name of the
 * underlying failure (`QuotaExceededError`, `VersionError`, `AbortError`, `DataCloneError`, ...),
 * or `IndexedDBUnavailable` when the browser has no usable IndexedDB. `cause` is the original error.
 * (A plain `err.code = ...` is impossible on a DOMException: `code` is a read-only legacy number.)
 */
export class DbError extends Error {
  /** @param {string} code @param {unknown} [cause] */
  constructor(code, cause) {
    super(code);
    this.name = 'DbError';
    this.code = code;
    this.cause = cause;
  }
}

/** Wrap anything thrown into a DbError whose `code` is the original error name. */
function toDbError(err) {
  if (err instanceof DbError) return err;
  const code = (err && err.name) || 'UnknownError';
  return new DbError(code, err);
}

// ---------------------------------------------------------------- UI notification hooks

const blockedListeners = new Set();
const versionChangeListeners = new Set();
const closeListeners = new Set();

function emit(set, info) {
  for (const fn of [...set]) {
    try { fn(info); } catch (e) { console.error('db.js listener failed', e); }
  }
}

/**
 * Register a callback for "another connection blocks us". Fires while `openDB()` (upgrade) or
 * `deleteEverything()` waits for other tabs to close their connections. The pending promise is NOT
 * rejected; it settles once the other tabs close.
 * @param {(info: {phase: 'open'|'delete'}) => void} fn
 * @returns {() => void} unsubscribe function
 */
export function onBlocked(fn) {
  blockedListeners.add(fn);
  return () => blockedListeners.delete(fn);
}

/**
 * Register a callback for "another tab wants to upgrade or delete the database". db.js has already
 * closed this tab's connection when it fires; the UI should show a "reload" banner.
 * @param {(info: {newVersion: number|null}) => void} fn
 * @returns {() => void} unsubscribe function
 */
export function onVersionChange(fn) {
  versionChangeListeners.add(fn);
  return () => versionChangeListeners.delete(fn);
}

/**
 * Register a callback for an unexpected connection close (storage cleared, disk removed...).
 * The next `openDB()` call opens a fresh connection.
 * @param {() => void} fn
 * @returns {() => void} unsubscribe function
 */
export function onClose(fn) {
  closeListeners.add(fn);
  return () => closeListeners.delete(fn);
}

// ---------------------------------------------------------------- connection

let dbPromise = null;
let openConn = null; // the live connection once an open succeeded (never a pending open)

/** Versioned schema. Fall-through switch: a fresh install runs every case, an upgrade only the missing ones. */
function upgrade(req, oldVersion) {
  const db = req.result;
  switch (oldVersion) {
    case 0: {
      const events = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
      events.createIndex('by_startedAt', 'startedAt');
      db.createObjectStore('snapshots', { keyPath: 'eventId' });
      db.createObjectStore('settings', { keyPath: 'key' });
    }
    // falls through
    // case 1: // v1 -> v2 goes here, e.g. req.transaction.objectStore('events').createIndex('by_peakRatio', 'peakRatio');
    //   (then bump DB_VERSION to 2). Never edit an old case.
  }
}

/**
 * Open (or create/upgrade) the `motionguard` database. Calls share one cached connection.
 * Rejects with `DbError` (`code` `VersionError`, `IndexedDBUnavailable`, `SecurityError`, `UnknownError`...).
 * While another tab blocks an upgrade, `onBlocked` listeners fire and the promise stays pending.
 * @returns {Promise<IDBDatabase>}
 */
export function openDB() {
  if (dbPromise) return dbPromise;
  const p = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB) {
      reject(new DbError('IndexedDBUnavailable'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      reject(toDbError(e));
      return;
    }
    req.onupgradeneeded = (e) => {
      try { upgrade(req, e.oldVersion); } catch (err) { req.transaction.abort(); reject(toDbError(err)); }
    };
    req.onblocked = () => emit(blockedListeners, { phase: 'open' });
    req.onsuccess = () => {
      const db = req.result;
      if (dbPromise !== p) { // deleteEverything() gave up on this open while it was pending: do not keep it
        try { db.close(); } catch { /* already closed */ }
        reject(new DbError('AbortError'));
        return;
      }
      openConn = db;
      db.onversionchange = (ev) => {
        db.close();
        if (openConn === db) openConn = null;
        if (dbPromise === p) dbPromise = null;
        emit(versionChangeListeners, { newVersion: ev.newVersion });
      };
      db.onclose = () => {
        if (openConn === db) openConn = null;
        if (dbPromise === p) dbPromise = null;
        emit(closeListeners, {});
      };
      resolve(db);
    };
    req.onerror = () => reject(toDbError(req.error));
  });
  dbPromise = p;
  p.catch(() => { if (dbPromise === p) dbPromise = null; });
  return p;
}

// ---------------------------------------------------------------- helpers

/** Promise for an IDBRequest. */
const reqP = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(toDbError(req.error));
});

/** Promise that resolves on transaction `complete` and rejects (DbError) on `abort`. */
const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(toDbError(tx.error ?? new DOMException('Transaction aborted', 'AbortError')));
});

/** Start a transaction, mapping synchronous failures (closed connection, bad store) to DbError. */
function startTx(db, stores, mode) {
  try {
    return db.transaction(stores, mode);
  } catch (e) {
    throw toDbError(e);
  }
}

// ---------------------------------------------------------------- events

/**
 * Save one event and its optional JPEG snapshot in ONE readwrite transaction (both or neither).
 * Create the Blob BEFORE calling (never await non-IndexedDB work inside a transaction).
 * Resolves with the new event id after the transaction `complete`s.
 * Rejects with `DbError`; `code` is `QuotaExceededError` when storage is full (call `pruneOldest`
 * and retry once), `DataCloneError` for a non-cloneable value, `AbortError`, `InvalidStateError`...
 * @param {IDBDatabase} db
 * @param {object} meta event fields (`startedAt`, `endedAt`, `peakRatio`, `boxCount`, `boxes`, `frameSize`,
 *   `settingsSnapshot`, `note`...). `id` is generated; `hasSnapshot` is set from `snapshot`.
 * @param {{blob: Blob, width: number, height: number}|null} snapshot
 * @returns {Promise<number>} the new event id
 */
export function saveEvent(db, meta, snapshot) {
  return new Promise((resolve, reject) => {
    if (!meta || !Number.isFinite(meta.startedAt)) { // would be invisible to listEvents/pruneOlderThan
      reject(new DbError('DataError'));
      return;
    }
    if (snapshot && !(snapshot.blob instanceof Blob)) {
      reject(new DbError('DataError'));
      return;
    }
    let tx;
    try {
      tx = startTx(db, ['events', 'snapshots'], 'readwrite');
    } catch (e) {
      reject(e);
      return;
    }
    let id;
    let failure = null;
    const fail = (err) => { // roll back both writes, remember the first cause
      failure ??= toDbError(err);
      try { tx.abort(); } catch { /* already finished */ }
    };
    tx.oncomplete = () => resolve(id);
    tx.onabort = () => reject(failure ?? toDbError(tx.error ?? new DOMException('Transaction aborted', 'AbortError')));
    try {
      const record = { ...meta, hasSnapshot: Boolean(snapshot) };
      delete record.id;
      const addReq = tx.objectStore('events').add(record);
      addReq.onsuccess = () => {
        id = addReq.result;
        if (!snapshot) return;
        try {
          tx.objectStore('snapshots').put({
            eventId: id,
            blob: snapshot.blob,
            width: snapshot.width,
            height: snapshot.height,
            bytes: snapshot.blob && typeof snapshot.blob.size === 'number' ? snapshot.blob.size : 0,
          });
        } catch (e) {
          fail(e); // e.g. DataCloneError: the event add is rolled back too
        }
      };
    } catch (e) {
      fail(e);
    }
  });
}

/**
 * List events newest first (by `startedAt`, via the `by_startedAt` index).
 * Paging: pass the `startedAt` of the last event of the previous page as `before` (strictly older events
 * are returned). To also not skip events that share that exact millisecond, additionally pass the last
 * event's `id` as `beforeId`: events with `startedAt === before` are then returned only if `id < beforeId`
 * (order is startedAt desc, id desc). Without `beforeId` the old behaviour applies (same-ms events skipped).
 * @param {IDBDatabase} db
 * @param {{limit?: number, before?: number, beforeId?: number}} [opts] `limit` default 50, `before` default Infinity (newest page)
 * @returns {Promise<object[]>} event records
 */
export async function listEvents(db, { limit = 50, before = Infinity, beforeId } = {}) {
  const tx = startTx(db, 'events', 'readonly');
  const unbounded = before === Infinity || before == null;
  const withId = !unbounded && Number.isFinite(beforeId);
  const range = unbounded ? null : IDBKeyRange.upperBound(before, !withId);
  const req = tx.objectStore('events').index('by_startedAt').openCursor(range, 'prev');
  const rows = [];
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || rows.length >= limit) { resolve(rows); return; }
      const v = cursor.value;
      if (!(withId && v.startedAt === before && !(v.id < beforeId))) rows.push(v);
      cursor.continue();
    };
    req.onerror = () => reject(toDbError(req.error));
  });
}

/**
 * Number of stored events.
 * @param {IDBDatabase} db
 * @returns {Promise<number>}
 */
export async function countEvents(db) {
  return reqP(startTx(db, 'events', 'readonly').objectStore('events').count());
}

/**
 * Read one event record.
 * @param {IDBDatabase} db
 * @param {number} id
 * @returns {Promise<object|undefined>} the event, or undefined if it does not exist
 */
export async function getEvent(db, id) {
  return reqP(startTx(db, 'events', 'readonly').objectStore('events').get(id));
}

/**
 * Object URL for an event's snapshot Blob. THE CALLER MUST `URL.revokeObjectURL()` it when the `<img>` goes away.
 * @param {IDBDatabase} db
 * @param {number} eventId
 * @returns {Promise<string|null>} `blob:` URL, or null if the event has no snapshot
 */
export async function getSnapshotURL(db, eventId) {
  const rec = await reqP(startTx(db, 'snapshots', 'readonly').objectStore('snapshots').get(eventId));
  return rec && rec.blob instanceof Blob ? URL.createObjectURL(rec.blob) : null;
}

/**
 * Delete an event and its snapshot in ONE transaction. Deleting a missing id is not an error.
 * @param {IDBDatabase} db
 * @param {number} id
 * @returns {Promise<void>}
 */
export async function deleteEvent(db, id) {
  const tx = startTx(db, ['events', 'snapshots'], 'readwrite');
  tx.objectStore('events').delete(id);
  tx.objectStore('snapshots').delete(id);
  await txDone(tx);
}

/**
 * Delete the `count` oldest events (and their snapshots) in one transaction. Use after a
 * `QuotaExceededError`, then retry `saveEvent` once.
 * @param {IDBDatabase} db
 * @param {number} count how many to delete
 * @returns {Promise<number>} how many events were actually deleted
 */
export async function pruneOldest(db, count) {
  const n = Math.floor(count);
  if (!(n > 0)) return 0;
  const tx = startTx(db, ['events', 'snapshots'], 'readwrite');
  const snaps = tx.objectStore('snapshots');
  const req = tx.objectStore('events').index('by_startedAt').openCursor(null, 'next');
  let deleted = 0;
  req.onsuccess = () => {
    const cursor = req.result;
    if (!cursor || deleted >= n) return;
    snaps.delete(cursor.value.id);
    cursor.delete();
    deleted++;
    cursor.continue();
  };
  await txDone(tx);
  return deleted;
}

/**
 * Retention: delete events (and snapshots) that started more than `days` days ago. Run at startup.
 * `days` <= 0, NaN or non-finite means "keep everything" and deletes nothing.
 * @param {IDBDatabase} db
 * @param {number} days
 * @returns {Promise<number>} how many events were deleted
 */
export async function pruneOlderThan(db, days) {
  if (!Number.isFinite(days) || days <= 0) return 0;
  const cutoff = Date.now() - days * 86400000;
  const tx = startTx(db, ['events', 'snapshots'], 'readwrite');
  const snaps = tx.objectStore('snapshots');
  const req = tx.objectStore('events').index('by_startedAt').openCursor(IDBKeyRange.upperBound(cutoff, true));
  let deleted = 0;
  req.onsuccess = () => {
    const cursor = req.result;
    if (!cursor) return;
    snaps.delete(cursor.value.id);
    cursor.delete();
    deleted++;
    cursor.continue();
  };
  await txDone(tx);
  return deleted;
}

// ---------------------------------------------------------------- settings
// db.js stores and returns only what was saved. DEFAULTS LIVE IN app.js (it owns the keys and ranges):
// `{ ...DEFAULTS, ...(await getAllSettings(db)) }`, or `getSetting(db, key, DEFAULTS[key])`.

/**
 * Read one setting.
 * @param {IDBDatabase} db
 * @param {string} key
 * @param {*} [fallback] returned when the key was never saved (a saved `null`/`false`/`0` is returned as is)
 * @returns {Promise<*>}
 */
export async function getSetting(db, key, fallback) {
  const rec = await reqP(startTx(db, 'settings', 'readonly').objectStore('settings').get(key));
  return rec === undefined ? fallback : rec.value;
}

/**
 * Save one setting (insert or replace). Resolves after the transaction commits.
 * @param {IDBDatabase} db
 * @param {string} key
 * @param {*} value any structured-cloneable value
 * @returns {Promise<void>}
 */
export async function setSetting(db, key, value) {
  const tx = startTx(db, 'settings', 'readwrite');
  tx.objectStore('settings').put({ key, value });
  await txDone(tx);
}

/**
 * All saved settings as a plain `{ key: value }` object (only keys that were saved; no defaults).
 * @param {IDBDatabase} db
 * @returns {Promise<Object<string, *>>}
 */
export async function getAllSettings(db) {
  const rows = await reqP(startTx(db, 'settings', 'readonly').objectStore('settings').getAll());
  const out = {};
  for (const { key, value } of rows) out[key] = value;
  return out;
}

// ---------------------------------------------------------------- delete everything

/**
 * "Delete all data": close the given connection (and the cached one), then `indexedDB.deleteDatabase`.
 * If another tab keeps a connection open, `onBlocked` listeners fire with `{phase:'delete'}` and this promise
 * keeps waiting; it resolves once the database is really deleted (after the other tabs close).
 * After it resolves, `openDB()` creates a fresh empty database. Discard the old `db` object.
 * Rejects with `DbError` on failure (never because of `blocked`).
 * @param {IDBDatabase} [db] the connection to close first (the cached connection is closed as well)
 * @returns {Promise<void>}
 */
export async function deleteEverything(db) {
  // Never await a pending open (it may sit behind another tab's blocked upgrade). Close the live
  // connection synchronously; a still-pending open sees dbPromise !== p when it succeeds and closes itself.
  const live = openConn;
  dbPromise = null;
  openConn = null;
  try { db?.close(); } catch { /* already closed */ }
  try { live?.close(); } catch { /* already closed */ }
  if (typeof indexedDB === 'undefined' || !indexedDB) throw new DbError('IndexedDBUnavailable');
  await new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.deleteDatabase(DB_NAME);
    } catch (e) {
      reject(toDbError(e));
      return;
    }
    req.onblocked = () => emit(blockedListeners, { phase: 'delete' });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(toDbError(req.error));
  });
}

// ---------------------------------------------------------------- storage

/**
 * Storage usage report (bytes; estimates are not exact). Fields are `null` where the browser cannot tell.
 * @returns {Promise<{usage: number|null, quota: number|null, persisted: boolean|null}>}
 */
export async function storageReport() {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  let usage = null, quota = null, persisted = null;
  try {
    if (s?.estimate) {
      const est = await s.estimate();
      usage = est.usage ?? null;
      quota = est.quota ?? null;
    }
  } catch { /* storage unavailable (opaque origin, disabled) */ }
  try {
    if (s?.persisted) persisted = await s.persisted();
  } catch { /* unavailable */ }
  return { usage, quota, persisted };
}

/**
 * Ask the browser to keep the library (`navigator.storage.persist()`). Call ONLY from a user click handler,
 * never on load. The browser may refuse (Chromium decides silently; Firefox prompts).
 * @returns {Promise<boolean>} true if persistent storage is granted, false if refused or unsupported
 */
export async function requestPersistence() {
  try {
    const s = navigator.storage;
    return s?.persist ? Boolean(await s.persist()) : false;
  } catch {
    return false;
  }
}
