---
name: static-vanilla-js
description: "MotionGuard code conventions for a no-build static site (plain HTML/CSS/JS, ES modules on the main thread, classic Web Worker, files under public/). Use when creating or editing any file in public/."
user-invocable: false
---

# Static vanilla JS conventions (SK-03)

Source: `docs/05-netlify-deployment.md` §1, `docs/03-opencv-wasm-workers.md` §5.

## Layout (one owner per file, see `docs/expert-roster.md` §5.3)

```
public/
├── index.html                 Uma
├── _headers                   Nora
├── css/app.css                Uma
├── js/app.js, js/ui-*.js      Uma
├── js/webcam.js               Camila
├── js/detector.js             Wren   (main-thread wrapper: worker, watchdog)
├── js/cv-worker.js            Wren   (classic worker, importScripts)
├── js/cv-pipeline.js          Iris   (pure pipeline functions, loaded by the worker)
├── js/db.js                   Ines
└── vendor/opencv-4.13.0/opencv.js   Wren
```

## Rules

- **No build step, no npm runtime dependencies, no frameworks, no bundler.** Files are served exactly as written.
- Main-thread files are **ES modules** (`<script type="module" src="js/app.js">`, `import … from './db.js'`). Use relative paths with the `.js` extension.
- The worker is a **classic** worker (`new Worker('js/cv-worker.js')`) because `opencv.js` is a UMD script loaded with `importScripts`. Therefore `cv-pipeline.js` must be a plain script (no `export`) that defines global functions (`initMats`, `processFrame`, `freeMats`), loaded via `importScripts('cv-pipeline.js')`.
- `importScripts` paths resolve relative to the **worker script's** URL.
- Modern evergreen-browser JS is fine (async/await, optional chaining, `??`). No transpiling.
- Use `const`/`let`, small pure functions, JSDoc on exported functions. No global state outside module scope except in the worker.
- UI strings come from `knowledge/ux-accessibility-designer/copy.md` (owned by Axel).
- Test locally with `cd public && python3 -m http.server 8080` → `http://localhost:8080` (a secure context). Never `file://`.
- Edit only files you own. For someone else's file, describe the change in your HANDOFF.
