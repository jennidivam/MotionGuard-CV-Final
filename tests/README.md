# MotionGuard tests (Quinn)

Node + Playwright library API (`require('playwright')`, preinstalled; **no npm install, no package.json, no dependencies**) against the real site served by `scripts/serve-local.py`, which applies the `netlify.toml` headers, so the **real CSP** is under test. Chromium is launched with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.

## Run

```bash
node tests/run-all.js                 # every spec, ~4-5 min (includes the 65 s Mat soak)
node tests/run-all.js --skip 11       # without the soak
node tests/run-all.js 04 05           # selected spec ids
node tests/run-all.js --verbose       # print each spec's details
STRICT=1 node tests/run-all.js        # PENDING counts as failure (use as release gate)
node tests/specs/09-stop-releases.js  # any spec runs on its own (starts and stops its own server)
```

Env: `SOAK_SECONDS` (default and minimum 60), `PORT` (8261-8269 only; the server lib refuses other ports). Exit code 0 = no FAIL, 1 = at least one FAIL (or a PENDING under `STRICT=1`). Servers and browsers are closed on exit.

## Layout

```
tests/run-all.js            starts the server, runs specs, prints PASS/FAIL/PENDING table, exit code
tests/mutations.js         mutation check: breaks one thing in a temp copy of public/ (MG_ROOT) and expects the matching spec to FAIL
                            (node tests/mutations.js [M1 M5 ...]); never touches public/
tests/lib/server.js         start/stop serve-local.py on 8261-8269
tests/lib/browser.js        fake-camera Chromium, session recorder (requests, console errors, page errors, CSP violations,
                            getUserMedia spy), fixture mounting
tests/lib/app.js            helpers that drive the real app (ids from public/index.html)
tests/lib/ui.js             selector map: the one place to change if Uma renames an id
tests/lib/ui-checks.js      UI halves of specs 04, 05, 10
tests/lib/engine.js         shared engine-level demo runs (detector.js + worker + demo-source.js, no UI), memoised
tests/fixtures/*            test pages (OUT of public/): served at <origin>/__fx/* through page.route with the same CSP headers
specs/NN-*.js               one spec per acceptance criterion + unit specs
```

**Fixtures are not deployed.** `mountFixtures()` answers `/__fx/*` from `tests/fixtures/` with the headers the real server sends for `/*` (so the CSP applies to them too), and everything else (`/js/*.js`, opencv.js, the worker) comes from the real server.

## Specs

| Spec | Criterion | What it checks | Can fail because |
|---|---|---|---|
| `01-clean-load` | 1 | all 4 pages: HTTP 200, zero console errors, zero page errors, zero CSP violations (`securitypolicyviolation` event + console), app reaches "detector ready" | any console error / CSP block / off-origin request |
| `02-wasm-ready` | 2 | real worker posts `ready`; `build`/`version` contains `4.13.0`; no console/CSP errors while loading | wrong build, worker fatal, CSP blocks Wasm/eval |
| `03-no-gum-before-start` | 3 | `getUserMedia` spy (`addInitScript`): 0 calls after load + 3 s idle, 0 in demo mode, exactly 1 after Start (one live video track, no audio), 0 again after reload | any early call |
| `04-motion-boxes` | 4 | engine: demo scene yields boxes while the person moves, none in the still start, never >20, no getUserMedia. UI: overlay canvas gets painted pixels and `#motion` reaches `detected` (demo **and** fake camera), overlay cleared after Stop | no boxes / stuck boxes |
| `05-sensitivity` | 5 | same demo frames to two detectors (sensitivity 80 = threshold 25, sensitivity 10 = threshold 95): ratio sum >1.3x and more frames with boxes at high; UI: slider 80 vs 10 on the same demo segment, overlay pixel sum and `detected` samples | sensitivity has no effect |
| `06-events-in-idb` | 6 | demo until >=1 event saved; raw IndexedDB read: v1, stores, index, event fields, boxes inside the frame, snapshot is a JPEG `Blob` with `size===bytes`, `hasSnapshot` consistent, timeline mirrors DB, thumbnail decodes | |
| `07-persist-reload` | 7 | after reload: same event ids in timeline, counters, DB counts, saved sensitivity restored | |
| `08-reset` | 8 | Cancel keeps data; Confirm empties events/snapshots/settings, timeline, counter, shows empty state, settings back to defaults; stays empty after reload | |
| `09-stop-releases` | 9 | Stop button and Esc: every track `ended`, `video.srcObject === null`, indicator hidden, title prefix removed; navigation away; demo Stop | camera left on |
| `10-responsive` | 10 | main-thread long tasks and rAF gaps while the worker processes demo frames (engine 22 s with two detectors = worst case; UI 12 s). Thresholds below | main thread blocked |
| `11-mat-soak` | 11 | `detector.requestStats()` every 2 s for 65 s of demo processing: `liveMats` constant and `heapMB` constant after an 8 s warm-up, >=300 frames processed | Mat or heap leak |
| `11b-pipeline-unit` | 11 | `cv-pipeline.js` on synthetic frames (still, moving square + IoU, sub-threshold noise, threshold, min area, ROI, MOG2 warm-up, bad input) and 600-frame Mat cleanup (liveMats, frameMats, Wasm heap flat; size change; `freeMats` twice) | |
| `12-static-deploy` | 12 | `netlify.toml` parses (tomllib), `publish="public"`, no build command/functions/redirects/`_headers`/build script; whole HTML/JS import graph loads with right MIME; served headers equal the toml (CSP, Permissions-Policy, nosniff, Referrer-Policy, immutable vendor, revalidate js); no inline script/style/handlers, no external resources, no network APIs in `public/js`; a whole session (4 pages, demo, event saved, Stop, Reset, camera) makes zero off-origin, zero non-GET, zero fetch/xhr/ping/websocket requests and zero requests after load | |
| `13-db-unit` | T-202a | `db.js` in a real browser: schema, atomic save (DataCloneError rolls back), paging, prune, delete, settings, `deleteEverything` blocked then resolved, `versionchange` closes + callback, `VersionError`, closed-connection error, quota via CDP + prune + retry. Edge cases from the review are recorded as `probes` (observed, not asserted) | |
| `14-event-recorder-unit` | T-301 | `event-recorder.js` with a fake clock: trigger frames, warm-up, end after 1500 ms, endedAt, peak/union/boxCount, cooldown, tick/flush/reset, `saveEventWithRetry` | |

### Thresholds for spec 10 (Design choice)
RAIL: respond to input within 100 ms (https://web.dev/articles/rail). So: **no long task >= 100 ms**, **rAF gap p99 < 50 ms** (60 Hz frame = 16.7 ms; 50 ms = three dropped frames), **max rAF gap < 150 ms**, at least 200 rAF samples (otherwise the page was throttled and the number means nothing). Long tasks are the browser's own >50 ms definition, so 100 ms leaves headroom for a loaded CI container.

## Known limits (honest scope)
- The fake camera is a synthetic pattern, not a real webcam: lifecycle and rendering are covered, image quality and real lighting are not. A real webcam, Firefox, Safari, mobile and a screen reader are manual checks (see `knowledge/qa-tester/test-plan.md` §6).
- `securitypolicyviolation` is read in the page; CSP violations inside the worker appear as console errors (forwarded by Playwright) and are caught by the console check.
- Fixture `pipeline.html` loads opencv.js on the main thread (product loads it in the worker); there Emscripten's `fetch(data:...)` of the embedded Wasm is blocked by `connect-src 'self'` and falls back to ArrayBuffer instantiation. That one console line is filtered in `11b` only; it is not seen in the worker (specs 01/02 have zero errors).
- Not covered yet: blocked *upgrade* (db.js is v1 only), v1 to v2 migration, 10-minute / 20-cycle soak (spec 11 is 65 s), Safari/Firefox, live Netlify URL (`docs/05` section 7).
