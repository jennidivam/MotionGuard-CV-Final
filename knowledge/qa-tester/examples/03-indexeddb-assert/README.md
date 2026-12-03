# 03 · IndexedDB assertions

**Purpose:** checks the `idb-contract` from inside the page with `page.evaluate`:
- the database `motionguard` is at version 1 with the stores `events`, `snapshots` and `settings`;
- the `events` store has the index `by_startedAt`;
- every event has its snapshot (they are saved in one transaction);
- the snapshot is a `Blob` of type `image/jpeg` whose size matches `bytes`;
- data survives navigation to another same-origin page;
- `indexedDB.deleteDatabase('motionguard')` succeeds (no `blocked`), and the database is gone from `indexedDB.databases()`. This is the "Delete all data" path.

**Files**
- `indexeddb-assert.test.js`: the test. Its `inspect()` function is reusable against the real app.
- `fixture/index.html`: creates the v1 schema and saves one event and its JPEG snapshot in one transaction.
- `fixture/blank.html`: a same-origin page with no scripts.

**How to run**
```bash
cd fixture && python3 -m http.server 8080 &
BASE_URL=http://127.0.0.1:8080/ node ../indexeddb-assert.test.js
```
To inspect the same data by hand, open DevTools → Application → IndexedDB → `motionguard` (see [`../../docs/04-devtools-memory-idb.md`](../../docs/04-devtools-memory-idb.md)).

**Test status:** Tested 2026-12-03 (Chromium 158.0.8127.36, Playwright 1.63.0, local static server):
- Against `fixture/`: `PASS indexeddb-assert {"version":1,"stores":["events","settings","snapshots"],"eventIndexes":["by_startedAt"],"eventCount":1,"snapshotCount":1,"snapshot":{"isBlob":true,"type":"image/jpeg","size":967,"bytes":967}}`, exit 0.
- Mutation check against a copy that never writes the snapshot: `FAIL indexeddb-assert: every event has its snapshot (one transaction) 1 !== 0`, exit 1.
