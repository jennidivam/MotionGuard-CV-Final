# MotionGuard test plan (build brief v1)

Owner: Quinn (qa-tester). Written 2026-12-03 for tasks T-202a (db.js review + suite) and T-301 (suite). Results are **not** recorded here: they go into [`test-results.md`](test-results.md) (append-only). Run instructions: [`tests/README.md`](../../tests/README.md).

## 1. Scope and approach
- Target: `public/` as served by `scripts/serve-local.py` (applies `netlify.toml`), so CSP, Permissions-Policy and cache rules are the real ones. Chromium via Playwright library, fake camera flags (`knowledge/qa-tester/docs/02-playwright-fake-media.md`).
- Layers (docs/01-test-strategy.md): privacy first (3, 12, 9), storage contract (6-8, db unit), pipeline correctness (4, 5, 11b), memory (11), responsiveness (10), recorder logic (14).
- Every check must be able to fail: each spec was run once against a deliberately broken copy (mutation check), see `test-results.md`.
- Test pages live in `tests/fixtures/` (never in `public/`); they are mounted at `/__fx/*` through `page.route` with the real headers.
- Ports: 8261-8269 only. No network access beyond localhost is needed or used.

## 2. Acceptance criteria to spec map

| # | Criterion | Spec | Evidence type | Notes |
|---|---|---|---|---|
| 1 | Site opens in Chrome, no console errors / CSP violations | `01-clean-load` | console + `securitypolicyviolation` | 4 pages |
| 2 | OpenCV/Wasm ready, build contains 4.13.0 | `02-wasm-ready` | worker `ready` message | engine-level; UI "ready" state in 01 |
| 3 | `getUserMedia` not called before Start | `03-no-gum-before-start` | `addInitScript` spy | also demo = 0, reload = 0 |
| 4 | Motion gives visible boxes | `04-motion-boxes` | detector results + overlay canvas pixels + `#motion` state | demo and fake camera |
| 5 | Sensitivity changes detection | `05-sensitivity` | same frames, two thresholds; UI slider 80 vs 10 | |
| 6 | Events + snapshots in IndexedDB | `06-events-in-idb` | raw IDB read in page | |
| 7 | Events persist after reload | `07-persist-reload` | ids, counters, settings | |
| 8 | Reset app data empties DB and UI | `08-reset` | raw IDB + DOM | cancel path too |
| 9 | Stop releases tracks | `09-stop-releases` | `readyState`, `srcObject` | button, Esc, navigation, demo |
| 10 | UI responsive during processing | `10-responsive` | longtask + rAF gaps | thresholds in README |
| 11 | `cv.Mat` cleanup | `11-mat-soak`, `11b-pipeline-unit` | `requestStats` liveMats/heapMB 65 s; pipelineStats 600 frames | |
| 12 | Static deploy readiness | `12-static-deploy` | file graph, headers, toml, request log | live URL is a separate manual/CI step |
| - | db.js review follow-up | `13-db-unit` | | T-202a |
| - | event-recorder logic | `14-event-recorder-unit` | | T-301 |

## 3. Pass / fail rules
- PASS = every assertion in the spec held in the run. FAIL = at least one failed; the reason string names it. PENDING = could not run (reason stated); never counted as pass. `STRICT=1` makes PENDING fail the gate.
- Release verdict (this build): all 14 specs PASS in one `node tests/run-all.js` run, plus the manual checks in section 6 recorded, plus the live-URL checklist (docs/05 section 7) after deploy.
- Flaky = result differs on re-run: record both outputs and fix the wait (UI state, not time).

## 4. Environment
Cloud container, headless Chromium (Playwright 1.63.0), Python 3.13 server, fake camera (synthetic pattern), demo mode (deterministic synthetic scene, 30 s loop). No GPU, no real webcam, single viewport 1280x800 (mobile 360 px is a manual/visual check).

## 5. Known gaps / risks (what the automated suite does not prove)
- Real webcam image quality and lighting; Firefox, Safari, iOS; assistive technology.
- Blocked upgrade and v1 to v2 migration (db.js is v1 only; no v2 yet). Covered instead: blocked `deleteEverything`, `versionchange` from another tab, `VersionError`.
- Soak is 65 s in the suite; the 10 min + 20 Start/Stop-cycle soak from `docs/` is a separate manual/long run (SOAK_SECONDS can lengthen spec 11, minimum 60).
- Detection accuracy on real footage (`.y4m` clips) is not measured; synthetic frames prove the logic, not real-world recall.
- Live Netlify URL: headers are checked against the local server that reads the same `netlify.toml`; Netlify's own precedence and `/*.wasm` rules must be re-checked on the deploy.

## 6. Manual checks for a human (not automated)
1. Real webcam: Start, grant, walk in front of it; boxes follow; Stop turns the camera light off.
2. Deny permission in the browser prompt: friendly message, Start usable again after re-allowing.
3. Unplug / busy camera (another app using it): `NotReadableError` message.
4. Keyboard only: Tab to Start, Enter, Esc stops; focus ends on Start; focus ring visible.
5. Screen reader (NVDA/VoiceOver): "Detector ready", "Camera on", "Motion detected", "Event saved", "Camera off" announced once each.
6. 360 px wide and 200 % zoom: no horizontal scroll, targets >= 44 px, contrast >= 4.5:1 in light and dark.
7. Firefox and Safari smoke (camera + IndexedDB + worker).
8. Two tabs: open the app twice, "Reset app data" in one; the other shows the storage banner.
9. 10-minute soak with Chrome Task Manager (JavaScript memory) and 20 Start/Stop cycles.
10. Live URL checklist `docs/05-netlify-deployment.md` section 7 (HTTPS, headers via `curl -sI`, zero requests after load).

## 7. Bug report format
Title, owner (CLAUDE.md table), steps, expected, actual, evidence (spec id + output line), contract broken. Quinn does not fix product code; bugs are routed by the orchestrator.
