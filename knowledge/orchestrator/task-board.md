# Task board

| ID | Owner | Deliverable | Acceptance checks | Depends on | Status |
|---|---|---|---|---|---|
| T-000 | meta-agent | Agent and skill files match roster | Audit checklist passes | n/a | done (initial build) |
| T-100 | orchestrator | Build brief v1 (`build-brief.md`): contracts A–E, layout, owners | Brief exists before wave 1 | n/a | done |
| T-101 | ux-accessibility-designer | `public/js/copy.js` + page copy | All states/errors/settings/pages covered; plain language | T-100 | done |
| T-102 | opencv-expert | `public/js/cv-pipeline.js` | Contract A; synthetic-frame tests: boxes, ROI, sensitivity effect, MOG2, Mats stable | T-100 | done |
| T-103 | wasm-worker-expert | vendor opencv.js, `cv-worker.js`, `detector.js` | Contract B; ready/fatal, transfer, busy, watchdog restart, debug stats | T-100 (A by contract) | done |
| T-104 | indexeddb-expert | `public/js/db.js` | Contract C; persistence across reload, blocked upgrade, reset, quota handling | T-100 | done |
| T-105 | webcam-media-expert | `webcam.js`, `demo-source.js` | Contract D; tracks released, errors mapped, demo without getUserMedia | T-100 | done |
| T-106 | netlify-docs-expert | `netlify.toml`, `scripts/serve-local.py` | Parses; local server applies headers | T-100 | done |
| T-201 | ui-designer | pages, CSS, app.js, ui-*.js, event-recorder.js | Integrates A–E; all required UX states | T-101..T-106 | done |
| T-202 | cross-review | Wren reviews cv-pipeline.js; Iris reviews worker/detector; Quinn reviews db.js; Axel reviews webcam errors | Findings fixed by owners | wave 1 | done |
| T-301 | qa-tester | `tests/` + full run of 12 acceptance criteria | All pass under the netlify.toml headers | T-201 | done |
| T-302 | ux-accessibility-designer | a11y review of the built UI | WCAG 2.2 AA checklist | T-201 | done |
| T-401 | netlify-docs-expert | README, handoff log, privacy statement check | Accurate, linked, matches QA results | T-301 | done |
| T-402 | meta-agent | sync skills with build brief | audit_team.py 0 errors | T-301 | done |
| T-203 | wasm-worker-expert | fix Iris's worker review | regression soak + restart test | T-202 | done |
| T-204 | opencv-expert | fix Wren's pipeline review | 31/31 checks | T-202 | done |
| T-205 | ui-designer | fix Axel's a11y review | 42/43 checks (1 bad assertion) | T-302 | done |
| T-206 | indexeddb-expert | fix Quinn's db.js review | spec 13 | T-202a | done |
| T-207 | qa-tester | update spec 13 for T-206 | run-all 15/15 | T-206 | done |
| T-208 | ui-designer | timeline paging passes beforeId | specs 01–14 | T-206 | done |
| T-403 | meta-agent | sync skills/contract/docs with db.js v1 | audit 0 errors | T-206 | done |
| T-500 | orchestrator | release gate: STRICT run, mutations, 10-min soak, README results | all pass | all | done |
