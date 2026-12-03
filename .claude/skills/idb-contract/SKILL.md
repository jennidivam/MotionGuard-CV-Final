---
name: idb-contract
description: "MotionGuard's IndexedDB contract (database motionguard, stores events/snapshots/settings, record shapes, migrations, transaction and quota rules, db.js API). Use when writing db.js, building the event library UI, or testing storage."
user-invocable: false
---

# IndexedDB contract (SK-07)

Source: `docs/04-indexeddb-storage.md`, `docs/expert-roster.md` §5.2.
Owner: **indexeddb-expert (Ines)**. Schema changes are proposed in a HANDOFF and approved by the **orchestrator**.

## Schema (`indexedDB.open('motionguard', DB_VERSION)`)

| Store | Key | Indexes |
|---|---|---|
| `events` | `id` (autoIncrement) | `by_startedAt` (`startedAt`); v2 adds `by_peakRatio` |
| `snapshots` | `eventId` | n/a |
| `settings` | `key` | n/a |

Event: `{ id, startedAt, endedAt, peakRatio, boxCount, boxes:[{x,y,w,h}], frameSize:{w,h}, settingsSnapshot, hasSnapshot, note }`. Times are `Date.now()` numbers.
Snapshot: `{ eventId, blob (image/jpeg), width, height, bytes }`.
Setting: `{ key, value }`. Keys: `threshold`, `minAreaRatio`, `blurSize`, `alpha`, `method`, `triggerFrames`, `cooldownSec`, `saveSnapshots`, `retentionDays`, `stopWhenHidden`.

## `public/js/db.js` API (other agents call only these)

`openDB()`, `saveEvent(db, meta, snapshotCanvas)`, `listEvents(db, {limit, before})`, `getSnapshotURL(db, eventId)`, `deleteEvent(db, id)`, `pruneOlderThan(db, days)`, `pruneOldest(db, count)`, `getSetting(db, key, fallback)`, `setSetting(db, key, value)`, `deleteEverything()`, `storageReport()`, `requestPersistence()`.

## Rules

1. Schema changes happen **only** in `onupgradeneeded` via fall-through `switch (event.oldVersion)`. Bump `DB_VERSION`; never lower it.
2. Handle `onblocked` (banner: close other tabs), `db.onversionchange` → `db.close()` + banner, `db.onclose`.
3. **No `await` on non-IDB work inside a transaction.** Make the JPEG Blob first, then open the transaction (avoids `TransactionInactiveError`).
4. Event + snapshot are written in **one** `readwrite` transaction over both stores, so both are saved or neither is.
5. Resolve on `complete`, reject on `abort`. Errors bubble request → transaction → database.
6. `QuotaExceededError` → `pruneOldest`, inform the user. Prune by `retentionDays` at startup.
7. UI must `URL.revokeObjectURL()` every snapshot URL when its `<img>` is removed.
8. Never save in `unload`/`pagehide`. Save each event when it happens.
9. `navigator.storage.persist()` only after a user action, never on load.
10. IndexedDB is per origin. Deploy Previews have separate, empty libraries. Private mode may discard data.
