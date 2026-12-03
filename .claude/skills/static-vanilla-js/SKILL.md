---
name: static-vanilla-js
description: "MotionGuard code conventions for a no-build static site (plain HTML/CSS/JS, ES modules on the main thread, classic Web Worker, files under public/). Use when creating or editing any file in public/."
user-invocable: false
---

# Static vanilla JS conventions (SK-03)

Source: `docs/05-netlify-deployment.md` §1, `docs/03-opencv-wasm-workers.md` §5.

## Layout as built (one owner per file, see `docs/expert-roster.md` §5.3)

```
public/
├── index.html, how-it-works.html, resources.html, privacy.html, favicon.svg   Uma
├── css/app.css                  Uma
├── js/app.js                    Uma   (entry module, wires everything)
├── js/ui-overlay.js, ui-status.js, ui-settings.js, ui-timeline.js,
│   ui-dialogs.js, ui-pages.js   Uma
├── js/event-recorder.js         Uma   (pure, unit-testable event logic)
├── js/copy.js                   Axel  (ES module: every user-facing string)
├── js/webcam.js, demo-source.js Camila
├── js/detector.js               Wren  (main-thread wrapper: worker, watchdog)
├── js/cv-worker.js              Wren  (classic worker, importScripts)
├── js/cv-pipeline.js            Iris  (classic script with globals, loaded by the worker)
├── js/db.js                     Ines
└── vendor/opencv-4.13.0/        Wren  (opencv.js + SOURCE.md)
netlify.toml, scripts/serve-local.py     Nora   (no public/_headers)
tests/**                                 Quinn
```

## Rules

- **No build step, no npm runtime dependencies, no frameworks, no bundler.** Files are served exactly as written.
- Main-thread files are **ES modules** (`<script type="module" src="js/app.js">`, `import … from './db.js'`). Use relative paths with the `.js` extension.
- The worker is a **classic** worker (`new Worker(new URL('./cv-worker.js', import.meta.url))` inside detector.js) because `opencv.js` is a UMD script loaded with `importScripts`. Therefore `cv-pipeline.js` must be a plain script (no `export`) that defines global functions (`initMats`, `processFrame`, `freeMats`, `pipelineStats`), loaded via `importScripts('cv-pipeline.js')`.
- `importScripts` paths resolve relative to the **worker script's** URL.
- Modern evergreen-browser JS is fine (async/await, optional chaining, `??`). No transpiling.
- Use `const`/`let`, small pure functions, JSDoc on exported functions. No global state outside module scope except in the worker.
- UI strings come from `public/js/copy.js` (`COPY`, `cameraError`, `storageError`, `fmt`; owned by Axel). Set them with `textContent` only.
- No inline `<script>` and no `style="…"` attributes (CSP `script-src 'self' …; style-src 'self'`).
- Test locally with `python3 scripts/serve-local.py 8080` → `http://localhost:8080` (a secure context; applies the `netlify.toml` headers, so the real CSP is tested). Never `file://`; plain `http.server` skips the headers.
- Edit only files you own. For someone else's file, describe the change in your HANDOFF.
