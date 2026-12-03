---
name: devtools-debugging
description: "Chrome DevTools procedures for diagnosing MotionGuard camera errors, OpenCV.js load failures, hung workers, IndexedDB problems and Wasm memory leaks. Use when debugging, writing test steps, or verifying a fix."
user-invocable: false
---

# DevTools debugging (SK-09)

Source: `docs/06-troubleshooting.md` (Chrome DevTools docs, MDN). Read the relevant table there before guessing.

## Where to look

| Problem | Panel / tool | What to check |
|---|---|---|
| Camera | Console (`isSecureContext`, `err.name`), Site settings → Camera, `enumerateDevices()` | Error name → table in `docs/06` §1 |
| OpenCV load | **Network** (filter `opencv`, status, `content-type`, size), Console | 404, wrong MIME for `.wasm`, CSP violation, used `cv` before ready |
| Worker | **Sources → Threads** (`cv-worker.js`), Console context dropdown | No `ready`, exception without reply, `DataCloneError`, detached buffer |
| Privacy | **Network** with *Preserve log* | Zero requests after initial load; no off-origin domains |
| IndexedDB | **Application → IndexedDB → motionguard** | Version, stores, *Total entries*, *Key generator value*. Click **Refresh** (no live update) |
| Quota | **Application → Storage** | Usage; *Simulate custom storage quota* to force `QuotaExceededError` |
| Memory | **Chrome Task Manager** (Shift+Esc, JavaScript memory column), **Performance** with Memory + forced GC, **Memory → Heap snapshot → Comparison** | Worker memory plateaus; no growth in `Mat`/`Blob`/detached `<img>` |

## Procedures

- **Memory soak:** run detection 10 min + 20 Start/Stop cycles. Pass = worker memory and `liveMats` plateau. Wasm leaks show as one growing `ArrayBuffer`/`WebAssembly.Memory`, not many objects.
- **Fake camera for repeatable tests:** launch Chromium with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`.
- **Denied camera:** Site settings → Camera → Block, reload, press Start, confirm the friendly message.
- **Blocked upgrade:** open two tabs, bump `DB_VERSION` in one, confirm the `blocked` banner and that the old tab closes its connection.
- **OpenCV C++ exceptions** arrive as numbers: `cv.exceptionFromPtr(err).msg`.

Record what you actually observed (screenshots, console output). Don't record expectations as results.
