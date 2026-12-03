# MotionGuard

A privacy-first motion detector that runs entirely in your browser. It watches your webcam (or a built-in demo scene) for changes in the picture, draws boxes around them, and keeps a short local log of when they happen with a snapshot.

Built as the final project for **CAI 2840 Computer Vision**. Source: <https://github.com/jennidivam/MotionGuard-CV-Final>

## What it does, and what it does not

- **Does:** detects **pixel change** between frames, with adjustable sensitivity, minimum object size, cooldown and a Focus Zone.
- **Does not:** recognise faces or people, identify anyone, or act as a security or safety system. A moving shadow, a pet or a change in lighting can trigger it.

## Features

- **Start Camera / Stop Camera.** The camera is requested only after you click Start. Stop releases every camera track. Esc also stops it.
- **Demo mode (no camera).** A deterministic synthetic scene (a person-like block walks through, a small object crosses) so you can try the app without a camera. It never calls the camera API.
- **Live boxes** drawn over the picture, with the picture and boxes in a live preview.
- **Focus Zone.** Drag a rectangle on the picture to ignore motion outside it. Presets (whole picture, centre, left, right, top, bottom, custom) are available in a select that works from the keyboard, and **Clear zone** resets it.
- **Settings** (saved on this device): sensitivity (1–100, default 80), minimum object size (0.1–10 % of the watched area, default 0.5 %), cooldown (0–120 s, default 10), frames to confirm (1–10, default 3), detection method (`diff` or `MOG2`, default `diff`), save snapshots, and stop the camera when the tab is hidden. Each setting has help text on the trade-offs.
- **Motion status and counters:** Idle / Watching / Motion detected, events this session, and saved events.
- **Event library (timeline):** newest first, with thumbnails and snapshots. Review an event with its boxes, delete one event, or **Reset app data** to delete every event, snapshot and setting (after a confirm dialog).
- **Performance panel:** frames per second, worker time per frame, Wasm memory (MB) and live OpenCV objects, so you can check for leaks.
- **Indicators:** a red "Camera ON" marker while the camera runs, and a permanent "Processed on this device" badge.
- **Pages:** How it works, Resources, Privacy.

## Architecture

```
webcam or demo source (webcam.js, demo-source.js)
   │  grabFrame(): 320 px wide, at most 12 fps (main thread)
   ▼
detector.js            one frame in flight; pixel buffer is transferred, not copied
   │  watchdog 5 s; up to 3 automatic restarts per minute
   ▼
cv-worker.js           classic Web Worker; loads OpenCV.js 4.13.0 (Wasm) once per worker
   │  cv-pipeline.js: blur → background model (diff or MOG2) → threshold
   │                  → open/dilate → Focus Zone → contours → boxes
   ▼
boxes ──► overlay canvas (ui-overlay.js) and event-recorder.js (start/end, cooldown)
                 │ snapshot (JPEG) + event record
                 ▼
          db.js  ── IndexedDB "motionguard" (events, snapshots, settings)
```

The main thread never runs OpenCV. Every `cv.Mat` is freed after use (`freeMats()` on stop); the perf panel shows the live count.

### File map

| Path | What it is |
|---|---|
| `public/index.html` | The app page |
| `public/how-it-works.html`, `resources.html`, `privacy.html` | Content pages |
| `public/css/app.css` | Shared styles (light and dark, responsive) |
| `public/js/app.js` | Wires everything together (main thread) |
| `public/js/webcam.js` | Camera start/stop, frame grab, JPEG snapshot, error codes |
| `public/js/demo-source.js` | Synthetic demo scene as a MediaStream |
| `public/js/detector.js` | Worker wrapper: one frame in flight, watchdog, restarts, metrics |
| `public/js/cv-worker.js` | Classic worker that loads OpenCV.js and the pipeline |
| `public/js/cv-pipeline.js` | Motion-detection pipeline (diff or MOG2, Focus Zone, boxes) |
| `public/js/event-recorder.js` | Pure event logic: when an event starts, ends, and cooldown |
| `public/js/db.js` | IndexedDB library: events, snapshots, settings, delete, prune, reset |
| `public/js/copy.js` | Every user-facing string |
| `public/js/ui-*.js` | Overlay, status, settings, timeline, dialogs, page content |
| `public/vendor/opencv-4.13.0/opencv.js` | Self-hosted OpenCV.js 4.13.0 (see `SOURCE.md` there) |
| `netlify.toml` | Publish folder and all security and cache headers |
| `scripts/serve-local.py` | Local static server that applies the `netlify.toml` headers |
| `tests/` | Browser and unit tests (see [`tests/README.md`](tests/README.md)) |
| `docs/` | Research notes behind the decisions |
| `knowledge/` | Per-agent reference notes and the build brief |

## Technology

- Plain HTML, CSS and JavaScript. **No framework, no bundler, no build step.**
- OpenCV.js 4.13.0 (WebAssembly), self-hosted under `public/vendor/`. It is not loaded from a CDN.
- A Web Worker for the image processing.
- IndexedDB for the local event library.
- Static hosting on Netlify (publish folder `public`).

## Privacy

Video frames, snapshots, boxes, events and settings **stay on the device**. There is no backend, no account, no analytics, no CDN and no web font. The page's Content Security Policy sets `connect-src 'self'`, so the app cannot send data to another server even if it had a bug. The camera is requested only after you press Start Camera, and `Permissions-Policy` allows the camera only for this site. Full statement: [`public/privacy.html`](public/privacy.html) (also linked from the app).

**Delete your data:** press **Reset app data** in the event library, or delete events one by one. Browsers also clear a site's storage when you clear site data for the address.

### Why the CSP allows `'unsafe-eval'`

The official OpenCV.js 4.13.0 build creates functions from strings (`new Function`) inside its binding layer. In headless Chromium 158 it does not start without `'unsafe-eval'` in `script-src`, and allowing it only for the worker did not help. So the site-wide policy is `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`. The risk is limited because there are no inline scripts, no remote script hosts and `connect-src 'self'`. Details: [`knowledge/netlify-docs-expert/docs/03-csp-opencv-finding.md`](knowledge/netlify-docs-expert/docs/03-csp-opencv-finding.md).

## Run it locally

```bash
python3 scripts/serve-local.py 8080
```

Then open **http://localhost:8080**.

- Use this server, not `file://`. Browsers do not run the Web Worker from a `file://` page, and the camera needs a secure context (`localhost` or `https://`).
- The script needs Python 3.11 or newer (it reads `netlify.toml` with `tomllib`), so the local page gets the same headers as the live site.
- The page works without a camera: press **Demo mode (no camera)**.

## Testing

Tests are in [`tests/`](tests/) and use Playwright (preinstalled in this environment, no `npm install`):

```bash
node tests/run-all.js            # every spec, about 5 minutes
SOAK_SECONDS=600 node tests/specs/11-mat-soak.js   # optional 10-minute memory soak
node tests/mutations.js          # checks that the specs catch 15 deliberate bugs
node tests/run-all.js --skip 11  # without the 65-second memory soak
```

Read [`tests/README.md`](tests/README.md) for the specs and their acceptance criteria. Specialists' per-task checks are recorded in [`docs/handoff-log.md`](docs/handoff-log.md).

**QA results.** These are from the release run on 2026-12-03: `STRICT=1 node tests/run-all.js`, headless Chromium 158, a fake camera and the demo scene. The headers came from the real `netlify.toml`, applied by `scripts/serve-local.py`.

| # | Acceptance criterion | Spec | Result and observed evidence |
|---|---|---|---|
| 1 | Site opens in Chrome | 01 | PASS: 4 pages, 0 console errors, 0 CSP violations |
| 2 | OpenCV.js / Wasm initialises | 02 | PASS: the worker reports `OpenCV.js 4.13.0`, loaded in about 0.4 s |
| 3 | Camera permission only after Start | 03 | PASS: 0 `getUserMedia` calls before the click, in demo mode or after a reload; 1 after Start |
| 4 | Motion draws boxes | 04 | PASS: overlay boxes drawn, the motion status reaches "detected", the overlay clears after Stop |
| 5 | Sensitivity affects detection | 05 | PASS: on the same frames, sensitivity 80 gives boxes in 113 of 165 frames and sensitivity 10 gives 0 |
| 6 | Events and snapshots saved in IndexedDB | 06 | PASS: raw IndexedDB read finds a JPEG Blob that decodes |
| 7 | Data persists after refresh | 07 | PASS: event ids and the saved settings survive a reload |
| 8 | Reset works | 08 | PASS: Cancel keeps the data; Confirm empties the database and the UI and restores the defaults |
| 9 | Stop releases the camera | 09 | PASS: tracks `ended` and `srcObject` null, via the button, Esc, page navigation and demo mode |
| 10 | UI stays responsive | 10 | PASS: 0 long tasks in the engine; in the app, 1 long task of 80 ms and a maximum frame gap of 66.7 ms (limits: under 100 ms and under 150 ms) |
| 11 | Every `cv.Mat` is deleted | 11, 11b | PASS: `liveMats` 13 and heap 128 MB flat over a 65 s soak and 600 synthetic frames. **A 10-minute soak also passed**: 4,589 frames, `liveMats` 13 and heap 128 MB at every one of 303 samples |
| 12 | Works as a static Netlify deploy | 12 | PASS: `netlify.toml` parses; 21 assets served with correct MIME types; served headers match the toml; 0 off-origin requests and 0 requests after load |
| + | `db.js` unit (32 checks) | 13 | PASS: atomic save and rollback, `DataError` validation, same-millisecond paging, prune, a blocked delete, `versionchange`, quota exceeded |
| + | Event recorder unit (26 checks) | 14 | PASS: start, end, cooldown, union box, retry |

Result: **PASS 15 · FAIL 0 · PENDING 0**. To show the tests can catch real bugs, `node tests/mutations.js` breaks the code in 15 different ways in a copy and checks that the matching spec fails each time; the results are recorded in [`knowledge/qa-tester/test-results.md`](knowledge/qa-tester/test-results.md).

## Deploy to Netlify

Netlify serves the `public/` folder. There is no build command. Headers come from `netlify.toml` at the repo root, so **a deploy must include `netlify.toml`**.

### 1. Git-connected site (recommended)

1. Push this repository to GitHub.
2. In Netlify, choose **Add new site → Import an existing project** and pick the repository.
3. Leave the build command **empty**. The publish directory is `public` (already set in `netlify.toml`).
4. Every push to the main branch deploys. Pull requests get Deploy Previews.

Source: [Create deploys](https://docs.netlify.com/deploy/create-deploys/), [File-based configuration](https://docs.netlify.com/build/configure-builds/file-based-configuration/).

### 2. Netlify CLI

Run from the **repository root** so the CLI reads `netlify.toml`:

```bash
npx netlify-cli deploy --dir=public           # draft URL for checks
npx netlify-cli deploy --dir=public --prod    # production (only with the owner's approval)
```

*Verify:* that the CLI applies the `netlify.toml` headers to a draft deploy. Check with the commands in the next section before relying on it.

### 3. Drag and drop (quick preview only)

Dragging the `public/` folder onto Netlify Drop uploads only that folder, so `netlify.toml` is not included and **the security and cache headers are not applied**. Use it only to look at the pages, never for the production site.

### Checks after every deploy

```bash
curl -sI https://YOUR-SITE.netlify.app/ | grep -i -E 'content-security-policy|permissions-policy|x-frame-options'
curl -sI https://YOUR-SITE.netlify.app/vendor/opencv-4.13.0/opencv.js | grep -i cache-control
```

Expect the CSP, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, and `Cache-Control: public, max-age=31536000, immutable` on the OpenCV file. Then open the site over `https://`, press **Start Camera**, check that boxes appear, and press **Stop Camera** (the camera light goes off). The full checklist is in [`docs/05-netlify-deployment.md`](docs/05-netlify-deployment.md) §7.

**Deploy Previews have their own origin, so their IndexedDB is separate from the production site.** Events saved on one site are not visible on another.

Notes on deploy methods and headers: [`knowledge/netlify-docs-expert/docs/01-deploy-methods.md`](knowledge/netlify-docs-expert/docs/01-deploy-methods.md), [`02-netlify-toml-and-headers.md`](knowledge/netlify-docs-expert/docs/02-netlify-toml-and-headers.md), [Custom headers](https://docs.netlify.com/manage/routing/headers/), [Caching overview](https://docs.netlify.com/build/caching/caching-overview/).

## How the team was built

The app was built by a team of AI subagents coordinated by an orchestrator agent (Juno): one owner per file, contracts agreed up front, and a written HANDOFF from each specialist. The rules are in [`CLAUDE.md`](CLAUDE.md). The models and roles are in [`docs/agent-brains.md`](docs/agent-brains.md), and the task-by-task record is in [`docs/handoff-log.md`](docs/handoff-log.md).

## Known limitations

- Tested in **headless Chromium** only. Firefox and Safari are not tested.
- Not tested with a **real webcam**: lighting, noise, and frame rate on the target laptop may differ from the fake camera used in tests.
- No **real screen-reader** test has been run. Keyboard and contrast checks are recorded in the handoff log.
- **MOG2** ignores the sensitivity, threshold, blur and alpha settings. The sensitivity slider is disabled in MOG2 mode.
- The **illumination guard** re-learns the background when more than 60 % of the picture changes at once (for example, a light is switched on).
- A Focus Zone smaller than 8 processing pixels on a side is ignored.
- The 10-minute memory soak was run through the real worker with the demo scene. The 20-cycle start/stop soak with a real camera has not been run.
- Not tested: the watchdog recovering from a hung worker in the integrated UI, and the camera error paths with real devices (permission denied, no camera, camera in use). The worker restart itself is tested at worker level.
- Small objects can pass slightly below the minimum-area setting, because the area filter runs after dilation, which joins the fragments of one object (Design choice).
- At very low sensitivity (below about 25) the demo scene produces no boxes.
- There is no automatic retention period. Events are removed with per-event delete or Reset app data, and snapshots can be turned off.
- The Netlify response headers on the live site have not been checked yet. Use the checks after every deploy above.
- The "final exam guide" entry on the Resources page has no link, because the course has not published a public URL for it.
- Snapshots and events belong to the browser profile. Anyone using that profile can open the event library.
- `'unsafe-eval'` stays in the CSP because OpenCV.js needs it (see above).

## Credits and licence

- **OpenCV.js 4.13.0** is released under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). It is redistributed unmodified; see [`public/vendor/opencv-4.13.0/SOURCE.md`](public/vendor/opencv-4.13.0/SOURCE.md).
- Background reading: [MDN Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API), [MDN IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API), [MDN getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [WebAssembly](https://webassembly.org/), [OpenCV.js tutorials](https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html).
- Project code: no licence file is included in this repository yet. Ask the repository owner before reusing it.
