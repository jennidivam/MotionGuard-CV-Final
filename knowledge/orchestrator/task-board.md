# Task board

| ID | Owner | Deliverable | Acceptance checks | Depends on | Status |
|---|---|---|---|---|---|
| T-000 | meta-agent | Agent and skill files match roster | Audit checklist passes | n/a | done (initial build) |
| T-100 | orchestrator | Build brief v1 (`build-brief.md`): contracts A–E, layout, owners | Brief exists before wave 1 | n/a | done |
| T-101 | ux-accessibility-designer | `public/js/copy.js` + page copy | All states/errors/settings/pages covered; plain language | T-100 | wave 1 |
| T-102 | opencv-expert | `public/js/cv-pipeline.js` | Contract A; synthetic-frame tests: boxes, ROI, sensitivity effect, MOG2, Mats stable | T-100 | wave 1 |
| T-103 | wasm-worker-expert | vendor opencv.js, `cv-worker.js`, `detector.js` | Contract B; ready/fatal, transfer, busy, watchdog restart, debug stats | T-100 (A by contract) | wave 1 |
| T-104 | indexeddb-expert | `public/js/db.js` | Contract C; persistence across reload, blocked upgrade, reset, quota handling | T-100 | wave 1 |
| T-105 | webcam-media-expert | `webcam.js`, `demo-source.js` | Contract D; tracks released, errors mapped, demo without getUserMedia | T-100 | wave 1 |
| T-106 | netlify-docs-expert | `netlify.toml`, `scripts/serve-local.py` | Parses; local server applies headers | T-100 | wave 1 |
| T-201 | ui-designer | pages, CSS, app.js, ui-*.js, event-recorder.js | Integrates A–E; all required UX states | T-101..T-106 | wave 2 |
| T-202 | cross-review | Wren reviews cv-pipeline.js; Iris reviews worker/detector; Quinn reviews db.js; Axel reviews webcam errors | Findings fixed by owners | wave 1 | wave 2 |
| T-301 | qa-tester | `tests/` + full run of 12 acceptance criteria | All pass under the netlify.toml headers | T-201 | wave 3 |
| T-302 | ux-accessibility-designer | a11y review of the built UI | WCAG 2.2 AA checklist | T-201 | wave 3 |
| T-401 | netlify-docs-expert | README, handoff log, privacy statement check | Accurate, linked, matches QA results | T-301 | wave 4 |
| T-402 | meta-agent | sync skills with build brief | audit_team.py 0 errors | T-301 | wave 4 |
