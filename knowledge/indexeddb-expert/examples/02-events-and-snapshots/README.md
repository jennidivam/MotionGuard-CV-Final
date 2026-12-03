# Example 02 · Event + JPEG snapshot in one transaction, newest-first paging

**Purpose:** a small sketch of MotionGuard's `db.js` (`db.js` here, ~80 lines) plus a self-checking test page. It covers [docs/02](../../docs/02-stores-keys-indexes-cursors.md) and [docs/03](../../docs/03-transactions-and-blobs.md).

- `saveEvent(meta, jpegBlob)`: the event and its snapshot are written in **one** `readwrite` transaction over `events` + `snapshots`. It resolves on `complete`, not on `add`'s `success`.
- `listEvents({ before, limit })`: `by_startedAt` cursor, direction `'prev'`, with `IDBKeyRange.upperBound(before, true)` for the next page.
- `getSnapshotURL(id)`: Blob → `URL.createObjectURL` (the caller revokes).
- `deleteAllEvents()`, `count(store)`. The connection closes itself on `versionchange` and reopens lazily after an unexpected `close`.

`index.html` makes a 160×120 JPEG with `canvas.toBlob(…, 'image/jpeg', 0.8)` **before** any transaction. It saves 3 events, pages through them, displays a snapshot read back from IndexedDB, and then checks:

- atomicity: a failed snapshot write → the event add is rolled back too
- transaction lifetime after an `await`
- `stopPropagation()` vs `preventDefault()` on a `ConstraintError`
- delete-all

## Run

```bash
cd knowledge   # from the repo root
python3 -m http.server 8101
```

Open `http://localhost:8101/indexeddb-expert/examples/02-events-and-snapshots/`. ES modules need http(s), not `file://`.

**Test status:** Tested 2026-12-03 in headless Chromium 158 via Playwright: `pass: true`. Observed results:

- Blob type `image/jpeg`. Pages `[3000,2000]` then `[1000]`. Snapshot read back from IndexedDB decoded as `160x120`.
- The snapshot `put` without `eventId` threw `DataError` synchronously. After `tx.abort()` the transaction rejected with `AbortError` and the event count stayed 3 (the event add was rolled back).
- After `await`ing a 20 ms timer, `add()` threw `TransactionInactiveError` and `tx.objectStore()` threw `InvalidStateError`.
- A `ConstraintError` handled with `stopPropagation()` only → the transaction **aborted**. With `preventDefault()` → **complete**, and the other write (id 999) was kept.
- After `deleteAllEvents()` the counts were `[0,0]`.
