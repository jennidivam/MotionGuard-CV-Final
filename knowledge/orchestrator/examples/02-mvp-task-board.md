# Example 2: Task-board breakdown for "build the MVP"

**Purpose:** a worked decomposition of the first release into owned, testable tasks in dependency order. Paste rows into `../task-board.md` when the build starts.
**How to use:** delegate every task whose `Depends on` tasks are `done`; tasks with the same phase number can run in parallel.
**Test status:** Not run (planning document). Ownership was cross-checked against `docs/expert-roster.md` §5.3: every file has exactly one owner.

| ID | Phase | Owner | Deliverable | Acceptance checks (abridged) | Depends on |
|---|---|---|---|---|---|
| T-010 | 1 | orchestrator | Contracts v1 recorded in decision log | worker-protocol + idb-contract skills match roster §5 | n/a |
| T-011 | 1 | ux-accessibility-designer | `flows.md`, `copy.md`, `wireframes.md` | Every camera/storage error has a copy key; Stop reachable by Esc in flows | T-010 |
| T-020 | 2 | webcam-media-expert | `public/js/webcam.js` | Start only from click; all 8 error names mapped to copy keys; Stop → all tracks `ended`, `srcObject` null | T-010 |
| T-021 | 2 | opencv-expert | `public/js/cv-pipeline.js` | Synthetic frames: static → 0 boxes, moving square → 1 box; liveMats constant | T-010 |
| T-022 | 2 | indexeddb-expert | `public/js/db.js` | See Example 1 acceptance checks | T-010 |
| T-023 | 2 | wasm-worker-expert | `public/vendor/opencv-4.13.0/opencv.js` + SHA-256 note | Served same-origin; loads in worker under project CSP | T-010 |
| T-030 | 3 | wasm-worker-expert | `cv-worker.js`, `detector.js` | `ready` < 5 s; every frame → one result/error; watchdog restarts hung worker | T-021, T-023 |
| T-040 | 4 | ui-designer | `index.html`, `app.css`, `app.js` | Overlay aligned with object-fit: contain; library paginates; object URLs revoked | T-011, T-020, T-022, T-030 |
| T-041 | 4 | netlify-docs-expert | `netlify.toml`, `public/_headers` | Headers per static-deploy-headers; files in sync | T-023 |
| T-050 | 5 | qa-tester | test plan + results | Privacy: 0 requests after load; memory soak plateaus; camera + IDB suites | T-040, T-041 |
| T-051 | 5 | ux-accessibility-designer | `a11y-audit.md` | WCAG 2.2 AA checks on built UI, defects filed | T-040 |
| T-060 | 6 | netlify-docs-expert | Live deploy (after user approval), `README.md`, `docs/report.md` | Post-deploy checklist passes on live URL | T-050 |
| T-061 | 6 | meta-agent | `audit-log.md` entry | Audit script passes; no drift between skills and docs | T-060 |

**Critical path:** T-010 → T-021 → T-030 → T-040 → T-050 → T-060.
