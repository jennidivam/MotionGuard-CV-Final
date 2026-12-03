# Example 03 · Reset and recovery

**Purpose:** the failure and reset paths from [docs/04](../../docs/04-blocked-upgrades-and-recovery.md), including MotionGuard's "Delete all data" function (`resetAll`: close own connection → `deleteDatabase` → report `blocked` → confirm on `success`).

`index.html` (self-checking, ~70 lines) checks:

1. Opening v1 after v2 exists → `VersionError`.
2. `indexedDB.open(name, 0)` → synchronous `TypeError`.
3. `deleteDatabase` of a database that never existed → `success`.
4. Reset while another connection with no `versionchange` handler is open → `blocked` until it closes.
5. Reset when the other connection closes on `versionchange` → no `blocked`.
6. `navigator.storage.estimate()`, `persisted()`, `persist()`.

## Run

```bash
cd knowledge   # from the repo root
python3 -m http.server 8101
```

Open `http://localhost:8101/indexeddb-expert/examples/03-reset-and-recovery/`.

**Test status:** Tested 2026-12-03 in headless Chromium 158 via Playwright: `pass: true`. Observed results:

- Lower version → `VersionError`. Version 0 → `TypeError`. Deleting a missing DB → `success, result=undefined`.
- Stubborn connection: `blocked` → (other closed after 100 ms) → `deleted`. Polite connection: `deleted` with no `blocked`. Afterwards `indexedDB.databases()` no longer listed it.
- `estimate()` returned numbers (quota 10240 MiB in this fresh headless profile; real-browser quotas differ, see docs/04). `persisted()` = `false`, `persist()` = `false` (headless Chromium refused silently; a real browser may differ).
- `QuotaExceededError` and eviction were **not** triggered (Not run: filling the quota is impractical in this harness). Private-mode behaviour was not tested.
