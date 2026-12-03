# Example 01 · Versioned open, fall-through migration, blocked upgrade

**Purpose:** shows the MotionGuard migration pattern ([docs/01](../../docs/01-versioning-and-migrations.md)) and what happens when an old connection is still open during an upgrade ([docs/04](../../docs/04-blocked-upgrades-and-recovery.md)).

`index.html` (self-checking, ~90 lines):

1. Creates `mg-ex01` at v1 (`events` with `by_startedAt`, `snapshots`, `settings`) and stores one event.
2. (Generic sandbox, not the shipped schema: MotionGuard ships v1 with no `by_peakRatio`.) Opens v2 while the v1 connection is still open. The v1 connection closes itself on `versionchange`, but 50 ms late, so `blocked` is visible. The v1→v2 step adds `by_peakRatio` and back-fills `peakRatio: 0` with a cursor on the versionchange transaction.
3. Opens a fresh database straight at v2, showing the fall-through runs every step.
4. Deletes both test databases.

## Run

```bash
cd knowledge   # from the repo root
python3 -m http.server 8101
```

Open `http://localhost:8101/indexeddb-expert/examples/01-versioned-open-and-blocked/`. The JSON result appears on the page (`"pass": true`).

**Test status:** Tested 2026-12-03 in headless Chromium 158 via Playwright: `pass: true`. Observed event order `upgradeneeded 0->1` → `versionchange on v1 conn (new=2)` → `blocked (old=1, new=2)` → `upgradeneeded 1->2` → `success v2`. v2 indexes were `by_peakRatio,by_startedAt`, the existing event was back-filled with `peakRatio 0`, and a fresh open at v2 ran a single `upgradeneeded 0->2` with both indexes.
