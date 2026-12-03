# 06 · Troubleshooting with Chrome DevTools

Open DevTools with **F12** / **Ctrl+Shift+I** (Cmd+Opt+I on macOS). The panels used below are **Console**, **Sources**, **Network**, **Application**, **Performance**, **Memory**, plus Chrome's **Task Manager** (Shift+Esc).

---

## 1. Camera permission errors

| Symptom | Likely cause | How to confirm | Fix |
|---|---|---|---|
| `TypeError: Cannot read properties of undefined (reading 'getUserMedia')` | Page not in a secure context (`http://` on a LAN IP, or `file://`) | Console: `isSecureContext` → `false` | Use `https://` (Netlify) or `http://localhost` |
| `NotAllowedError` immediately, no prompt | User previously blocked, or Permissions-Policy/iframe blocks camera | Click the address-bar tune/lock icon → *Site settings* → Camera; DevTools → *Application* → *Frames* → *top* → *Permissions Policy* | Reset the permission; check the `Permissions-Policy: camera=(self)` header; don't embed in an iframe without `allow="camera"` |
| `NotAllowedError` on macOS even after "Allow" | OS-level privacy setting denies Chrome the camera | System Settings → Privacy & Security → Camera | Enable the browser there and restart it |
| `NotReadableError` | Camera is in use by another app/tab or a driver error | Close Zoom/Teams/other tabs; check `chrome://media-internals` | Retry after closing them |
| `NotFoundError` | No camera / disabled in BIOS / virtual device missing | `await navigator.mediaDevices.enumerateDevices()` in Console | Plug in a camera. For demos, DevTools-free option: Chrome flag `--use-fake-device-for-media-stream` |
| `OverconstrainedError` (`err.constraint` names it) | Requested resolution/frameRate unsupported | Log `err.constraint` | Use `ideal` not `exact`. Retry with `{video:true}` |
| Camera light stays on after Stop | Some track not stopped, or a second stream was started | Console: `document.querySelector('video').srcObject?.getTracks().map(t=>t.readyState)` | Stop **all** tracks, disable Start while starting, clear `srcObject` |
| Black video | `play()` not called / autoplay blocked | Console errors about `play()` | `video.muted = true; playsInline = true; await video.play()` after a click |

Testing denial on purpose: *Site settings → Camera → Block*, reload, press Start, and confirm your friendly message appears.

## 2. OpenCV.js loading failures

| Symptom | Cause | Check | Fix |
|---|---|---|---|
| Stuck at "Loading OpenCV…" | 404 on `opencv.js` (wrong path, file not deployed) | **Network** → filter `opencv` → status | Fix path relative to the **worker file's** URL. `importScripts` resolves relative to the worker script |
| `NetworkError: Failed to execute 'importScripts'` | Same as above, or CSP `script-src` blocks it | Console + Network | Correct path. Allow `'self'` |
| `TypeError: … Incorrect response MIME type. Expected 'application/wasm'` | Separate `.wasm` served as `application/octet-stream`/`text/html` | Network → `.wasm` → *Headers* → `content-type` | Add the `/*.wasm` header rule ([05](05-netlify-deployment.md)) or use the single-file build |
| `.wasm` returns your `index.html` (200, small size) | SPA redirect rule `/* /index.html 200` catches the missing file | Network → response preview | Fix the path. Avoid catch-all redirects |
| `CompileError: WebAssembly.instantiate(): Refused to compile… 'unsafe-eval'` / `wasm-unsafe-eval` | CSP too strict | Console CSP violation message | Add `'wasm-unsafe-eval'`. An `EvalError` mentioning `'unsafe-eval'` from opencv.js 4.13.0 needs `'unsafe-eval'` too (verified; see docs/05 §3) |
| `cv is not defined` / `cv.Mat is not a constructor` | Used `cv` before the runtime was ready | Log in `onRuntimeInitialized` | Wait for `Module.onRuntimeInitialized` or `cv.then(() => resolve())`. In 4.13.0 `cv` is a thenable, not a Promise: the tutorial's `instanceof Promise` unwrap skips the wait and **`await cv` hangs** (verified 2026-12-03) |
| Works locally, not on Netlify | Case-sensitive paths (`OpenCV.js` vs `opencv.js`) | Network 404 | Match case exactly |
| Very slow first load | Several-MB file + compile | Network → *Size*/*Time*; Performance panel | Long-cache the versioned file. Show a progress message |

## 3. A worker that hangs or crashes

**Find the worker:** *Sources* → left pane *Threads* (or the *Page* tree) lists `cv-worker.js`. Select it to set breakpoints and pause. The Console's context dropdown (top-left, "top") lets you run code **inside the worker**, e.g. `cv.getBuildInformation()`.

| Symptom | Cause | Fix |
|---|---|---|
| No `ready` message ever | `importScripts` failed silently before your handlers existed | Wrap `importScripts` in try/catch and `postMessage` the error. Listen to `worker.onerror` |
| Results stop arriving, UI still fine | An exception inside `processFrame`, so `inFlight` never reset | Always reply (with `type:'error'`) in a `catch`. Main thread resets `inFlight` on error |
| Exception shows only a number (e.g. `6815744`) | OpenCV C++ exception pointer | `cv.exceptionFromPtr(err).msg` (exported in 4.13.0 bindings) |
| `DataCloneError` on `postMessage` | Tried to send a `cv.Mat`, function or DOM node | Send `ImageData`/`ArrayBuffer`/plain objects only |
| Frame buffer is empty (`byteLength 0`) on main thread | You transferred it and then reused it | Create a new `ImageData` each frame, or don't reuse the transferred buffer |
| UI janky even with a worker | Processing on main thread by mistake, or huge frames | Performance panel: check long tasks on *Main*; downscale to 320 px |
| Worker grows slower over time | Memory leak (see §5) | Fix deletes. Watchdog restarts as a safety net |

**Watchdog pattern:** if no reply for 5 s → `worker.terminate()` → create a new worker ([03](03-opencv-wasm-workers.md)). `terminate()` frees the whole Wasm heap.

Measure: worker returns `ms` per frame. Show it in a debug overlay (e.g. "detector: 12 ms / frame, 10 fps").

## 4. IndexedDB problems

From [Chrome DevTools: View and change IndexedDB data](https://developer.chrome.com/docs/devtools/storage/indexeddb):

* *Application* panel → **IndexedDB** → `motionguard` shows **origin and version**. Click a store to see records. *Total entries* and *Key generator value* (next auto key) are shown.
* **Data does not update in real time.** Click **Refresh** (store) or **Refresh database**.
* Keys and values **can't be edited in the panel**. Use the Console or a **Snippet** (*Sources → Snippets*) to run code against the DB.
* Delete a record (select → Delete), **Clear object store**, **Delete database**, or *Application → Storage → **Clear site data*** (with IndexedDB ticked).

From the [Application panel overview](https://developer.chrome.com/docs/devtools/application): *Application → Storage* shows usage per storage type and lets you **simulate a custom storage quota**, which is the easiest way to test `QuotaExceededError` handling.

| Symptom | Cause | Fix |
|---|---|---|
| New store/index missing after code change | `DB_VERSION` not bumped, so `upgradeneeded` didn't run | Increase version. Add a migration `case` |
| Upgrade never finishes; app waits | `blocked`: another tab holds the old version | Implement `onversionchange → db.close()`. Show "close other tabs" |
| `VersionError` | Deployed code has a lower version than the user's DB | Never decrease the version |
| `TransactionInactiveError` | `await` on non-IDB work inside a transaction | Create Blob first, then open transaction ([04](04-indexeddb-storage.md)) |
| Event saved but snapshot missing | Separate transactions, second one failed | Write both stores in **one** transaction |
| `QuotaExceededError` | Disk/quota full | Prune, lower JPEG quality, delete old events (no retention setting in v1). Test with simulated quota |
| Library empty on another URL | IndexedDB is **per origin** | Expected: Deploy Preview URLs have separate data |
| Data vanishes after closing window | Incognito/private mode, or eviction | Explain in UI. Offer `navigator.storage.persist()` |
| Thumbnails leak memory | `URL.createObjectURL` never revoked | `URL.revokeObjectURL` when removing the `<img>` |

## 5. Memory leaks

From [Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems) and [Record heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots):

1. **Chrome Task Manager** (Shift+Esc, right-click header → enable *JavaScript memory*). Watch the tab's and the **dedicated worker's** memory while detection runs for 5–10 min. Healthy = sawtooth that plateaus. Leak = steady climb.
2. **Performance panel** with *Memory* checked: start and end the recording with a forced GC (*Collect garbage*, the bin icon). If the JS heap ends higher than it started after GC, something is retained.
3. **Memory panel → Heap snapshot**: take one, run Start→Stop several times, take another, switch to **Comparison**. Look at *# New* for `Mat`, `MatVector`, `HTMLImageElement`, `Blob`. Use the **Class filter** and the **Retainers** pane to see what keeps them alive. Filter *Objects retained by detached nodes* for removed thumbnails still referenced.

**Special case: Wasm heap leaks.** Leaked `cv.Mat` pixels live in the Wasm linear memory (one big `ArrayBuffer`). A heap snapshot shows a growing **`ArrayBuffer`/`WebAssembly.Memory`**, not thousands of objects.

The 4.13.0 build starts with a 128 MB heap and can grow to 1 GB ([CMakeLists.txt](https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt)). Watch the **dedicated worker** row in Chrome's Task Manager, or keep a live-Mat counter in the worker:

```js
// in cv-worker.js (debug builds)
let liveMats = 0;
const track = (m) => (liveMats++, m);
const free  = (m) => { if (m && !m.isDeleted()) { m.delete(); liveMats--; } };
// every 100 frames: postMessage({ type: 'debug', liveMats });  → must stay constant
```

Emscripten heaps grow but never shrink, so a rising-then-flat memory number is fine. A number that keeps rising every few seconds means a missing `.delete()`. Typical culprits: `contours.get(i)` without `delete()`, `clone()` per frame, `matFromImageData` per frame without `finally`, MOG2 recreated on every Start.

## 6. Quick diagnostic snippet (paste in Console, top context)

```js
({
  secure: isSecureContext,
  gum: !!navigator.mediaDevices?.getUserMedia,
  worker: typeof Worker,
  idb: !!window.indexedDB,
  offscreen: typeof OffscreenCanvas,
  storage: await navigator.storage?.estimate?.(),
  persisted: await navigator.storage?.persisted?.(),
  devices: (await navigator.mediaDevices.enumerateDevices()).map(d => d.kind),
})
```

## Sources

* Chrome DevTools, IndexedDB: https://developer.chrome.com/docs/devtools/storage/indexeddb
* Chrome DevTools, Fix memory problems: https://developer.chrome.com/docs/devtools/memory-problems
* Chrome DevTools, Heap snapshots: https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots
* Chrome DevTools, Console: https://developer.chrome.com/docs/devtools/console/log
* MDN, getUserMedia exceptions: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
* MDN, Using Web Workers (errors, importScripts): https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
* MDN, Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
* OpenCV.js core bindings (`exceptionFromPtr`): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/core_bindings.cpp
