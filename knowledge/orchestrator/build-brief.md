# Build brief v1 (MotionGuard app): authoritative for this build

Owner: orchestrator (Juno). Date: 2026-12-03. Extends `docs/expert-roster.md` §5 and the `worker-protocol` / `idb-contract` skills. Where this file and a skill differ, **this file wins** (meta-agent syncs the skills after the build).

## Goal
A polished, responsive, static web app in `public/` that runs entirely in the browser: webcam (or demo) → OpenCV.js 4.13.0 in a Web Worker → bounding boxes + motion events with JPEG snapshots in IndexedDB. Deployable on Netlify with no build step.

## Pages (all in `public/`, plain HTML/CSS/JS, no frameworks, no CDN, no inline `<script>` or `style="…"` attributes: CSP `script-src 'self' …; style-src 'self'`)
- `index.html` (app), `how-it-works.html`, `resources.html`, `privacy.html`. Shared `css/app.css`, shared header/nav and footer markup in each page.
- JS modules on the main thread (`<script type="module" src="js/app.js">`). The worker is a **classic** worker.

## File layout and owners
| File | Owner |
|---|---|
| `public/vendor/opencv-4.13.0/opencv.js` (official file, sha256 63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0) | Wren |
| `public/js/cv-pipeline.js` (classic script, globals) | Iris |
| `public/js/cv-worker.js` (classic worker), `public/js/detector.js` (ES module) | Wren |
| `public/js/db.js` (ES module) | Ines |
| `public/js/webcam.js`, `public/js/demo-source.js` (ES modules) | Camila |
| `public/js/copy.js` (ES module: every user-facing string) | Axel |
| `public/index.html`, `how-it-works.html`, `resources.html`, `privacy.html`, `public/css/app.css`, `public/js/app.js`, `public/js/ui-*.js`, `public/js/event-recorder.js`, `public/favicon.svg` | Uma |
| `netlify.toml`, `scripts/serve-local.py` | Nora |
| `tests/**` | Quinn |
| `README.md`, `docs/handoff-log.md` (orchestrator drafts the log, Nora polishes) | Nora |

## Contract A: pipeline globals (Iris → Wren). `cv-pipeline.js` defines, with no DOM use:
- `initMats(width, height)`: allocate long-lived Mats for this processing size (call again after size change; frees old ones first).
- `processFrame(imageData, settings) → { boxes:[{x,y,w,h}], ratio, warmup }`: boxes in processing pixels, largest first, max 20. `warmup:true` while the background is being seeded (first frame; for MOG2 the first ~15 frames).
- `freeMats()`: delete everything (idempotent).
- `pipelineStats() → { liveMats, frameMats }`: long-lived objects held (13 while running) and per-frame objects alive (0 between frames).
- `processFrame` before `initMats` (or after `freeMats`) initialises itself for the frame size (decision 2026-12-03); the worker only sends frames between `start` and `stop`.
- `settings` = `{ method:'diff'|'mog2', threshold:5..100, minAreaRatio:0.0005..0.1, blurSize: odd 3..31, alpha:0.01..1, dilateIterations:0..5, roi: null | {x,y,w,h} (normalized 0..1 of the frame) }`.
- **ROI (Focus Zone):** when `roi` is set, motion outside it is ignored (mask zeroed outside), `ratio` and `minAreaRatio` are relative to the ROI area, boxes stay in full-frame processing pixels.
- Changing `method` or frame size resets the background model.

## Contract B: worker protocol v1.1 (Wren). Same as the skill, plus:
- `result` = `{ boxes, ratio, ms, t, warmup }` (`ms` = processing time in the worker).
- main → worker `{type:'debug'}` → worker → main `{type:'debug', liveMats, heapMB}` (`heapMB` from `cv.HEAPU8.length`).
- Wait for OpenCV with `Module.onRuntimeInitialized` (never `await cv`). OpenCV is loaded **once per worker**; a watchdog restart creates a new worker (reload) and is reported to the UI.
- `detector.js` exports `createDetector({ workerUrl, onReady, onResult, onError, onFatal, onStatus })` → `{ start(width, height, settings), submit(imageData, settings) → boolean (false if busy/not ready; buffer transferred only when true), stop(), requestStats() → Promise<{liveMats, heapMB}>, restart(), destroy(), state }` with `state` ∈ `'loading'|'ready'|'running'|'restarting'|'failed'`. Watchdog 5000 ms, max 3 automatic restarts per minute then `failed`.

## Contract C: db.js (Ines). Database `motionguard`, stores as in the skill. API (all async, ES module):
`openDB()`, `saveEvent(db, meta, snapshot|null)` (snapshot = `{blob,width,height}`; event + snapshot in ONE transaction; returns id; rejects with `DataError` if `startedAt` is not a finite number or the snapshot blob is not a `Blob`), `listEvents(db,{limit,before,beforeId})` (newest first, ties by id desc; next page: `before = last.startedAt, beforeId = last.id`, so same-millisecond events are not skipped; without `beforeId` only strictly older events), `countEvents(db)`, `getEvent(db,id)`, `getSnapshotURL(db,eventId)` (caller revokes), `deleteEvent(db,id)` (event + snapshot together), `pruneOldest(db,count)`, `pruneOlderThan(db,days)` (available, but v1 has no automatic retention or `retentionDays`: users control data via per-event delete, snapshot toggle and Reset app data), `getSetting(db,key,fallback)`, `setSetting(db,key,value)`, `getAllSettings(db)` → plain object, `deleteEverything(db)` (closes, deletes the database, resolves once the database is really deleted; if other tabs block it, `onBlocked({phase:'delete'})` listeners fire and it keeps waiting until they close, so it never rejects because of blocked), `storageReport()` → `{usage, quota, persisted}`, `requestPersistence()`. Callbacks: `onBlocked(fn)`, `onVersionChange(fn)` for the UI banner. Errors carry `code` = DOMException name (`QuotaExceededError`, `VersionError`, `InvalidStateError`, `UnknownError`…).

## Contract D: webcam.js + demo-source.js (Camila)
- `webcam.js`: `startCamera({deviceId}?) → Promise<MediaStream>` (only called from a click; video only, ideal 1280×720), `stopCamera()` (stops **every** track, clears `video.srcObject`), `isActive()`, `onTrackEnded(fn)`, `attach(video, stream)`, `grabFrame(video, procWidth=320) → ImageData|null` (downscaled, aspect kept, reuses one OffscreenCanvas/canvas), `captureSnapshot(video, {maxWidth:640, quality:0.8}) → Promise<{blob,width,height}>`, `frameLoop(video, cb, fpsCap=12) → cancel()` (requestVideoFrameCallback with fallback), `cameraErrorCode(err)` → one of `NotAllowedError|NotFoundError|NotReadableError|OverconstrainedError|SecurityError|AbortError|NotSupportedError|TypeError|InsecureContext|Unknown`. Auto-stop when the page is hidden is a setting (`stopWhenHidden`, default true) handled by app.js using `isActive()/stopCamera()`.
- `demo-source.js`: `startDemo() → MediaStream` from `canvas.captureStream(15)` showing a deterministic synthetic scene (gray room, a moving person-like block, an occasional second object), and `stopDemo()`. Same `attach`/`grabFrame`/`captureSnapshot` code path; **never** calls getUserMedia. UI labels it "Demo mode (no camera)".

## Contract E: copy.js (Axel)
`export const COPY = {...}` with every visible string: titles, explanations, buttons, states (loading OpenCV, ready, camera off/on, permission prompt, permission denied, no camera, camera busy, insecure context, worker restarted, worker failed, storage blocked, storage full, empty timeline, reset confirm), camera error messages keyed by `cameraErrorCode`, storage error messages keyed by code, setting labels + help text explaining trade-offs (sensitivity, minimum area, cooldown, focus zone, method), and the text content for How It Works, Resources and Privacy pages (as structured data or HTML-safe strings). Plain language, honest scope (pixel change, not a security system, not face recognition).

## UI behaviour (Uma)
- Settings (persisted in the `settings` store, restored on load): `sensitivity` 1–100 (default 80) → `threshold = clamp(105 - sensitivity, 5, 100)`; `minAreaPct` 0.1–10 % (default 0.5) → `minAreaRatio = pct/100`; `cooldownSec` 0–120 (default 10); `triggerFrames` 1–10 (default 3); `method` 'diff'|'mog2' (default 'diff'); `roi` normalized rect or null; `saveSnapshots` (default true); `stopWhenHidden` (default true); `procWidth` 320; `fpsCap` 12.
- Event recorder (`event-recorder.js`, pure, unit-testable): an event **starts** after `triggerFrames` consecutive frames with ≥1 box (non-warmup), tracks `peakRatio`, union of boxes and `boxCount` max, **ends** after 1500 ms without boxes; a new event cannot **start** within `cooldownSec` after the previous event started; the snapshot is taken at the start frame (JPEG, boxes NOT burned in; boxes stored in the record and drawn on review).
- Overlay canvas over the video, boxes scaled from processing size, Focus Zone drawn and editable by drag on the overlay (plus "Clear zone"); "motion" indicator (idle / watching / motion), event counter, fps + worker ms + heap MB + live Mats panel, camera-active indicator (red dot + text + `● ` title prefix) and a permanent "processed locally" privacy badge.
- Timeline: newest first, lazy thumbnails, review dialog with the snapshot and boxes, delete one, Reset app data (confirm dialog → `deleteEverything` → reload state).
- Start Camera enabled only after the worker is `ready`. Demo mode button works without a camera.
- Responsive (360 px → desktop), dark/light via `prefers-color-scheme`, `prefers-reduced-motion`, keyboard accessible, WCAG 2.2 AA.

## Deploy (Nora)
`netlify.toml`: `publish = "public"`, no build command, headers for `/*` (CSP `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`), `/*.wasm` `Content-Type: application/wasm`, `/vendor/*` immutable 1 year, `/js/*` `/css/*` `/*.html` revalidate. **Headers only in netlify.toml (no `_headers` file)**: one source of truth.
`scripts/serve-local.py PORT`: static server for `public/` that applies the `netlify.toml` headers (so local tests run under the real CSP).

## Rules for every agent in this build
- Work in `/home/user/motionguard-cv-final`. Edit only your files. Do **not** commit or push (the orchestrator does).
- Use only your assigned local ports. Kill your servers when done.
- Test what you build in headless Chromium via Playwright (`require('playwright')`, `chromium.launch()`; fake camera: args `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`). Report observed output; never claim untested results.
- End with a HANDOFF block (handoff-protocol skill).
