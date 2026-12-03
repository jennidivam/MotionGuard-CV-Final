---
name: idb-contract
description: "MotionGuard's IndexedDB contract (database motionguard v1, stores events/snapshots/settings, record shapes, settings keys and defaults, migrations, transaction and quota rules, the db.js API as built). Use when writing db.js, building the event library UI, or testing storage."
user-invocable: false
---

# IndexedDB contract (SK-07)

Source: `public/js/db.js` and `public/js/app.js` / `ui-settings.js` (as built, T-104/T-201), `knowledge/orchestrator/build-brief.md` Contract C, `docs/04-indexeddb-storage.md`, `docs/expert-roster.md` §5.2.
Owner: **indexeddb-expert (Ines)**. Schema changes are proposed in a HANDOFF and approved by the **orchestrator**.

## Schema (`indexedDB.open('motionguard', DB_VERSION)`, currently **1**)

| Store | Key | Indexes |
|---|---|---|
| `events` | `id` (autoIncrement) | `by_startedAt` (`startedAt`) is the only index in v1. |
| `snapshots` | `eventId` | n/a |
| `settings` | `key` | n/a |

A `by_peakRatio` index (on `peakRatio`) is a possible future v2 only: **not implemented**, nothing queries it, and `DB_VERSION` stays 1 until the orchestrator approves a schema change.

Event: `{ id, startedAt, endedAt, peakRatio, boxCount, boxes:[{x,y,w,h}], startBoxes:[{x,y,w,h}], frameSize:{w,h}, settingsSnapshot, hasSnapshot, note }`. Times are `Date.now()` numbers.
- `boxes` = union box(es) of the event (drawn dashed in review); `startBoxes` = boxes of the confirming start frame (drawn solid). Both are in processing pixels; `frameSize` is the processing size. `startBoxes` is added by `event-recorder.js`; db.js stores whatever `meta` carries.
- `settingsSnapshot` (built by app.js) = `{ sensitivity, minAreaPct, cooldownSec, triggerFrames, method, roi }`. `note` is `''`. db.js sets `id` and `hasSnapshot`.
- Snapshot: `{ eventId, blob (image/jpeg, boxes not burned in), width, height, bytes }`.
- Setting: `{ key, value }`.

## Settings keys and defaults (defaults live in `ui-settings.js` `DEFAULTS`, not in db.js)

`sensitivity` 80 (1..100), `minAreaPct` 0.5 (0.1..10), `cooldownSec` 10 (0..120), `triggerFrames` 3 (1..10), `method` `'diff'` (`'diff'|'mog2'`), `roi` `null` (normalized `{x,y,w,h}` or null), `saveSnapshots` true, `stopWhenHidden` true. `procWidth` 320 and `fpsCap` 12 are in `DEFAULTS` but are not user-editable or saved. There is **no** `retentionDays` setting and no automatic retention in v1 (orchestrator decision): users control data via per-event delete, the snapshot toggle and Reset app data. `pruneOlderThan` exists in db.js but the app does not call it on a schedule. Pipeline values (`threshold`, `blurSize`, `alpha`, `dilateIterations`, `minAreaRatio`) are derived by `toPipelineSettings()` and are **not** stored.
Load pattern: `settings = sanitize({ ...DEFAULTS, ...await db.getAllSettings(conn) })`. `getAllSettings` returns only saved keys; a saved `false`/`null` is kept.

## `public/js/db.js` API (ES module; other agents call only these)

- Hooks (register **before** `openDB()`, each returns an unsubscribe): `onBlocked(fn({phase:'open'|'delete'}))` (pending promise waits, is not rejected); `onVersionChange(fn({newVersion}))` (connection already closed → reload banner); `onClose(fn)` (unexpected close; next `openDB()` reopens).
- `openDB()` (cached connection) → `IDBDatabase`.
- `saveEvent(conn, meta, snapshot|null)` → new id. `snapshot` = `{blob,width,height}` (make the Blob first, e.g. `captureSnapshot`). Event + snapshot in **one** transaction; a failure on either rolls back both. Rejects with `DbError` code `DataError` (before any write) if `meta.startedAt` is not a finite number or `snapshot.blob` is not a `Blob`.
- `listEvents(conn, {limit=50, before=Infinity, beforeId})` newest first, ties by id desc (next page: `before = last.startedAt, beforeId = last.id`; without `beforeId` only strictly older events), `countEvents(conn)`, `getEvent(conn, id)`.
- `getSnapshotURL(conn, eventId)` → blob URL or `null` (caller revokes). `deleteEvent(conn, id)` (event + snapshot together).
- `pruneOldest(conn, count)`, `pruneOlderThan(conn, days)` (`days` ≤ 0 or NaN = keep all).
- `getSetting(conn, key, fallback)`, `setSetting(conn, key, value)`, `getAllSettings(conn)`.
- `deleteEverything(conn)`: closes `conn` and the cached connection, then `indexedDB.deleteDatabase`. Resolves only once the database is really deleted; while another tab blocks it, `onBlocked({phase:'delete'})` fires and the promise keeps waiting. Afterwards discard `conn`, call `openDB()` (fresh empty database) and reload UI state (app.js resets to `DEFAULTS`).
- `storageReport()` → `{usage, quota, persisted}` (null where unknown). `requestPersistence()` → boolean, only from a click.
- `DbError extends Error`: `code` = DOMException name (`QuotaExceededError`, `DataCloneError`, `DataError`, `VersionError`, `InvalidStateError`, `AbortError`, `SecurityError`, `UnknownError`) or `IndexedDBUnavailable` (not a DOMException: run detection-only and show the banner); `cause` = original error. Map `code` to text with `storageError(err)` from `copy.js`.
- `event-recorder.js` `saveEventWithRetry(db, conn, meta, snapshot)`: on `QuotaExceededError` prune oldest once, retry once, then surface storage-full.

## Rules

1. Schema changes happen **only** in `upgrade()` via fall-through `switch (oldVersion)`. Bump `DB_VERSION`; never lower it; never edit an old case.
2. Handle blocked, `versionchange` (close + banner) and `close` through the hooks above.
3. **No `await` on non-IDB work inside a transaction.** Make the JPEG Blob first, then open the transaction (avoids `TransactionInactiveError`).
4. Event + snapshot are written in **one** `readwrite` transaction over both stores.
5. Resolve on `complete`, reject on `abort`.
6. `QuotaExceededError` → `pruneOldest`, retry once, inform the user.
7. UI must `URL.revokeObjectURL()` every snapshot URL when its `<img>` is removed.
8. Never save in `unload`/`pagehide`. Save each event when it ends.
9. `navigator.storage.persist()` only after a user action, never on load.
10. IndexedDB is per origin. Deploy Previews have separate, empty libraries. Private mode may discard data.
