# MotionGuard: Research Documentation

**Course:** CAI 2840 Computer Vision, Final Exam Project
**Project:** MotionGuard, a privacy-first, browser-based webcam motion detector with a local activity log.

MotionGuard lets a user voluntarily turn on their webcam, detects movement in real time with OpenCV.js (WebAssembly) running in a Web Worker, draws bounding boxes around moving regions, and saves timestamped motion events with snapshots to a local IndexedDB library. It is deployed as **static files on Netlify**. There is **no backend, no cloud processing, no external API and no API key**. Webcam frames and event data never leave the user's device.

## Index

| # | Topic | What it answers |
|---|---|---|
| [01](01-cv-pipeline.md) | **Computer vision pipeline** | Grayscale → Gaussian blur → frame differencing / MOG2 → threshold → morphology → contours → bounding boxes. Exact OpenCV.js 4.13.0 signatures, recommended parameters, limitations |
| [02](02-webcam-capture.md) | **Webcam capture** | `getUserMedia`, secure contexts, every error name and message, stopping all tracks, frame-grab loop with back-pressure |
| [03](03-opencv-wasm-workers.md) | **OpenCV.js, WebAssembly, memory and workers** | How opencv.js loads (`cv` Promise, `onRuntimeInitialized`), single-file vs `.wasm`, why every `cv.Mat` must be `.delete()`d, worker architecture, watchdog |
| [04](04-indexeddb-storage.md) | **IndexedDB event library** | Versioned schema, migrations, `blocked`/`versionchange`, atomic event + Blob snapshot writes, transactions lifetime, quotas, eviction, error table |
| [05](05-netlify-deployment.md) | **Netlify static deployment** | Folder layout, `netlify.toml`, headers (CSP, Permissions-Policy), `application/wasm`, caching defaults and immutable vendor files, deploy methods, checklist |
| [06](06-troubleshooting.md) | **Troubleshooting with Chrome DevTools** | Camera permission errors, OpenCV load failures, hung workers, IndexedDB issues, memory leaks (Task Manager, Performance, heap snapshots) |
| [07](07-privacy-responsible-design.md) | **Privacy and responsible design** | Opt-in, visible camera indicator, Stop control, no transmission (enforced by CSP), data minimisation, honest scope, demo verification script |
| [Roster](expert-roster.md) | **Expert-agent team** | The 10 agents (4 required, 5 supporting, 1 meta-agent): names, roles, skills, shared skills, knowledge folders, models, contracts, file ownership, workflow |

## Architecture in one picture

```
┌──────────────────────── Browser tab (https://<site>.netlify.app) ────────────────────────┐
│ MAIN THREAD                                         WEB WORKER (cv-worker.js)            │
│  [Start Camera] ─► getUserMedia ─► <video>          importScripts(opencv.js) ─► Wasm     │
│                     │ drawImage + getImageData        ▲                     │            │
│                     └── ImageData (transferred) ──────┘                     ▼            │
│  overlay <canvas> ◄── {boxes, ratio, ms} ◄──── gray→blur→absdiff→threshold→morph→contours │
│        │                                                                                 │
│  event logic (trigger, cooldown) ─► snapshot toBlob(JPEG) ─► IndexedDB "motionguard"     │
│  [Stop Camera] ─► track.stop() on every track          (events · snapshots · settings)  │
└──────────────────────────────── nothing is sent over the network ────────────────────────┘
          ▲ static files only (HTML, JS, opencv.js) from Netlify CDN, once
```

## Key decisions (summary)

1. **Frame differencing with a running-average background** by default (transparent, fast, easy to explain). **MOG2** as an advanced option. `accumulateWeighted` is not exported in opencv.js 4.13.0, so the running average uses `cv.addWeighted`.
2. **Process at ~320×240, 10–15 fps** in a **classic Web Worker** with one frame in flight (back-pressure) and a watchdog.
3. **Long-lived Mats allocated once**, per-frame Mats freed in `finally`, all freed on Stop.
4. **IndexedDB v1 schema:** `events` (autoIncrement, `by_startedAt` index), `snapshots` (Blob, keyed by `eventId`), `settings`. Event and snapshot written in **one transaction**.
5. **Self-hosted, versioned `opencv.js`** (single-file build, no `.wasm` MIME risk) cached immutably. App JS always revalidated.
6. **CSP `connect-src 'self'`** and `Permissions-Policy: camera=(self)` make the privacy promise technically enforced, not just stated.

## Sources consulted

| Source | URL | How it was read |
|---|---|---|
| OpenCV.js 4.13.0 tutorials | https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html | The site returns a Cloudflare bot challenge to automated readers, so the **identical tutorial sources at tag 4.13.0** were read: https://github.com/opencv/opencv/tree/4.13.0/doc/js_tutorials, plus `platforms/js/opencv_js.config.py`, `modules/js/src/helpers.js`, `make_umd.py`, `core_bindings.cpp`, `modules/js/CMakeLists.txt` |
| WebAssembly | https://webassembly.org/ · https://webassembly.org/docs/security/ | Read directly |
| MDN Web Workers | https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API | Read directly (+ Using Web Workers, Transferable objects, OffscreenCanvas) |
| MDN IndexedDB | https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API | Read directly (+ Using IndexedDB, IDBTransaction, blocked/versionchange events, Storage quotas) |
| MDN Media | https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia | Read directly (+ MediaStreamTrack.stop, Secure Contexts, Permissions-Policy) |
| Chrome DevTools IndexedDB | https://developer.chrome.com/docs/devtools/storage/indexeddb | Read directly (+ Memory problems, Heap snapshots, Application panel) |
| Netlify | https://docs.netlify.com/ | Read directly: Create deploys, File-based configuration, Custom headers, Caching overview |

**Labels used in the docs:** quoted text and facts with a link are from the source. Items marked *Design choice* are our engineering decisions. Items marked *Verify* must be tested in a real browser before the final submission. **None of the code in these docs has been run yet.** It is reference code for the implementation phase.

_Research compiled 2026-12-03._
