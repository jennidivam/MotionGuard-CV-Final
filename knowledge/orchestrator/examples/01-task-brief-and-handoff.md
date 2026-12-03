# Example 1: TASK brief and HANDOFF for a real MotionGuard task

**Purpose:** shows a complete, self-contained delegation (Juno → Ines) and the report that comes back, in the formats of the `handoff-protocol` skill.
**How to use:** copy the TASK block as the prompt of an Agent call to `indexeddb-expert`; review the returned HANDOFF with the checklist in `../docs/task-decomposition-and-handoffs.md` §3.
**Test status:** Not run. This is a document template, not code. The format was checked by hand against `.claude/skills/handoff-protocol/SKILL.md` (all required fields present).

---

## TASK (orchestrator → indexeddb-expert)

```
TASK T-031 · Owner: indexeddb-expert
Goal: Implement public/js/db.js v1 so the UI can save, list and delete motion events with JPEG snapshots.
Context:
  - Contract idb-contract v1 is frozen (decision-log 2026-12-03): DB "motionguard", stores events
    (keyPath id, autoIncrement, index by_startedAt), snapshots (keyPath eventId), settings (keyPath key).
  - Uma (ui-designer) will call only the API listed in the idb-contract skill.
  - Camila's captureSnapshot() returns a Promise<Blob> (image/jpeg). saveEvent receives a canvas,
    per docs/04 §4; it must create the Blob BEFORE opening the transaction.
Inputs to read: docs/04-indexeddb-storage.md, knowledge/indexeddb-expert/, .claude/skills/idb-contract/SKILL.md
Files you may edit: public/js/db.js, knowledge/indexeddb-expert/**
Deliverable: public/js/db.js (ES module) exporting the full idb-contract API, DB_VERSION = 1.
Acceptance checks:
  - Fresh profile: openDB() creates 3 stores + by_startedAt index (DevTools → Application → IndexedDB).
  - saveEvent() writes event + snapshot in ONE readwrite transaction; aborting it leaves neither.
  - listEvents({limit: 2}) returns the 2 newest events, newest first.
  - deleteEverything() removes the database; onblocked shows the "close other tabs" message key.
  - QuotaExceededError → pruneOldest() + message key storage.quotaExceeded.
Constraints: privacy-guardrails (no network); edit only files listed; no await on non-IDB work inside a transaction.
Return: a HANDOFF block.
```

## HANDOFF (indexeddb-expert → orchestrator)

```
## HANDOFF
From: indexeddb-expert · Task: T-031
Status: partial
Summary: db.js implements openDB (v1 schema + onblocked/onversionchange/onclose), saveEvent,
  listEvents, getSnapshotURL, deleteEvent, pruneOlderThan, pruneOldest, get/setSetting,
  deleteEverything, storageReport, requestPersistence.
Files changed: public/js/db.js: new file (≈220 lines)
Contract impact: PROPOSED: add optional `thumbnailBlob` (160×120 JPEG) to snapshots records so the
  library list doesn't decode full-size images. Additive, no version bump needed for existing data.
Evidence: Playwright (headless Chromium) test tests/db.spec.js: 4/5 checks passed.
  Quota check Not run: needs DevTools "simulate custom storage quota", not available headless.
Open Verify items: QuotaExceededError path in a real browser with simulated quota.
Requests: ui-designer should call URL.revokeObjectURL() when thumbnails leave the DOM (idb-contract rule 7).
  qa-tester should run the quota test manually in Chrome.
Questions for the user: Default retention, 7 or 30 days?
Risks: none
```

## What Juno does next (Design choice)

1. Contract proposal → decide (e.g. accept), log in `decision-log.md`, TASK for `meta-agent` to update `idb-contract`, re-brief `ui-designer`.
2. Requests → TASK T-032 (qa-tester, manual quota test), add revoke rule to Uma's next TASK.
3. Ask the user the retention question.
4. Mark T-031 `partial → waiting on T-032`.
