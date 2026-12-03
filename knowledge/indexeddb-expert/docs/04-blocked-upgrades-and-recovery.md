# 04 · Blocked upgrades, unexpected close, reset and recovery

## Blocked upgrades and `versionchange`

**Sourced** ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), [blocked event](https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event), [versionchange event](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event)):

- When `open()` asks for a higher version, every other open connection (another tab, or an old connection in the same page) receives **`versionchange`**.
- Until they close, the new request receives **`blocked`** and `upgradeneeded` waits. Once they are closed, the upgrade proceeds.
- The fix: every connection handles `versionchange` by calling `db.close()` (and tells the user to reload).

```js
db.onversionchange = () => { db.close(); showBanner('MotionGuard was updated in another tab. Please reload.'); };
req.onblocked = () => showBanner('Close other MotionGuard tabs to finish updating.');
```

## Unexpected close

**Sourced** ([IDBDatabase close event](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/close_event)): `close` fires when the connection is closed **unexpectedly**, e.g. the storage was removed or the user cleared browsing data. It does **not** fire for a normal `db.close()`. **Sourced** ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), "Warning about browser shutdown"): on browser quit, disk removal or lost permissions, every transaction on the affected database is aborted with an `AbortError`, then the connection closes, then `close` fires. MDN also warns never to tie transactions to unload events: they will never complete.

Recovery (Design choice): on `close`, drop the cached connection and reopen lazily on the next operation.

## Reset: `deleteDatabase`

**Sourced** ([IDBFactory.deleteDatabase()](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/deleteDatabase)):

- Returns a request immediately. Deletion is asynchronous. `success` fires with `result === undefined`.
- Deleting a database that does not exist **does not throw**.
- Other open connections get `versionchange`. If one doesn't close, the deletion is **blocked**: `blocked` fires and deletion stays pending until every connection closes.

MotionGuard's "Delete all data" (Design choice): close our own connection first, call `deleteDatabase('motionguard')`, show a "close other tabs" banner on `blocked`, confirm only on `success`.

## Errors to recover from

| Error | When (Sourced) | MotionGuard response (Design choice) |
|---|---|---|
| `VersionError` | An already-open (stale) page opens with an outdated version; MDN says to listen for it ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)). Observed in example 03 when opening v1 after v2 exists | Old cached code. Ask the user to hard-reload. Never auto-delete |
| `TypeError` | `open()` version ≤ 0 or not a number ([open()](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open)) | Bug: fix the constant |
| `QuotaExceededError` | Writing more than the origin's quota ([quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)) | Prune oldest events, retry once, show storage message |
| `ConstraintError` | `add` with an existing key, or duplicate store/index name | Use `put` or check first |
| `TransactionInactiveError` | Request after the transaction auto-committed | Restructure: prepare data before the transaction |
| `AbortError` / `close` event | Storage cleared, browser shutdown | Reopen. Tell the user data may be gone |

## Storage quota, persistence and eviction

**Sourced** ([Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [estimate()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate), [persist()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)):

- Storage is **per origin**. Data is **best-effort** by default.
- Chromium allows an origin up to 60 % of total disk. Firefox best-effort is the smaller of 10 % of disk or 10 GiB (group limit). Safari browser apps are about 60 %.
- `navigator.storage.estimate()` → `{ usage, quota, usageDetails? }` in bytes. *"The returned values are not exact."* Throws `TypeError` if storage is unavailable (opaque origin, storage disabled).
- `navigator.storage.persist()` resolves `true` if persistent storage is granted. *"The browser may or may not honor the request."* Firefox prompts. Chromium and Safari decide silently.
- Eviction: under storage pressure, browsers evict **best-effort** origins **least-recently-used first**. Safari can also evict origins that aren't used regularly. Persistent origins are skipped.
- **Private browsing** may use different quotas, and data is usually deleted when the private session ends.

MotionGuard (Design choice): show `usage / quota` in the library footer. Call `persist()` only from a user action (e.g. "Keep my event library"). Explain that private windows forget events.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
- https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/close_event
- https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/deleteDatabase
- https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open
- https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate
- https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist
- https://developer.chrome.com/docs/devtools/storage/indexeddb
