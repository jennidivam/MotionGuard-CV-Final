# IndexedDB knowledge (Ines)

Read this folder before answering. Prefer these notes over memory. Each note labels claims **Sourced** (with link), **Design choice** or **Observed/Verify**, and ends with its official sources.

## Reference notes (`docs/`)

| Note | Covers |
|---|---|
| [01 · Versioning and migrations](docs/01-versioning-and-migrations.md) | `open(name, version)`, `upgradeneeded`, fall-through `switch(oldVersion)`, never lower the version |
| [02 · Stores, keys, indexes, cursors](docs/02-stores-keys-indexes-cursors.md) | `keyPath`/`autoIncrement`, `add` vs `put` errors, `createIndex`, `IDBKeyRange`, newest-first paging |
| [03 · Transactions and Blobs](docs/03-transactions-and-blobs.md) | Modes, auto-commit/lifetime, error bubbling and abort (incl. observed `preventDefault` behaviour), Blob snapshots, object URLs |
| [04 · Blocked upgrades and recovery](docs/04-blocked-upgrades-and-recovery.md) | `versionchange`/`blocked`/`close`, `deleteDatabase`, `VersionError`, `QuotaExceededError`, `estimate`/`persist`, eviction, private mode |

## Tested examples (`examples/`)

Run any of them with `cd knowledge && python3 -m http.server 8101`, then open the URL given in its README.

| Example | Shows | Test status |
|---|---|---|
| [01-versioned-open-and-blocked](examples/01-versioned-open-and-blocked/) | v1→v2 migration with back-fill; `blocked` while an old connection is open; fresh install at v2 | Tested 2026-12-03, headless Chromium 158: pass |
| [02-events-and-snapshots](examples/02-events-and-snapshots/) | `db.js` sketch: event + JPEG in one transaction, newest-first paging, object URL, abort atomicity, lifetime, delete-all | Tested 2026-12-03, headless Chromium 158: pass |
| [03-reset-and-recovery](examples/03-reset-and-recovery/) | `VersionError`, `TypeError`, `deleteDatabase` blocked vs polite tab, `estimate`/`persist` | Tested 2026-12-03, headless Chromium 158: pass (quota exhaustion not run) |

## Project docs and official links

- [`../../docs/04-indexeddb-storage.md`](../../docs/04-indexeddb-storage.md): schema, migrations, transactions, quota, error table
- [`../../docs/06-troubleshooting.md`](../../docs/06-troubleshooting.md) §4: DevTools for IndexedDB
- MDN Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN Storage quotas and eviction: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- Chrome DevTools IndexedDB: https://developer.chrome.com/docs/devtools/storage/indexeddb
