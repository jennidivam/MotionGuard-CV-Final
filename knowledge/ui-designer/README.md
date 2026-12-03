# UI knowledge (Uma)

Read this folder before designing or building UI, and prefer these notes over memory.

## Reference notes (`docs/`)

| File | Covers |
|---|---|
| [docs/overlay-canvas-over-video.md](docs/overlay-canvas-over-video.md) | Processing → intrinsic → displayed coordinates, `object-fit: contain`/`cover` maths, devicePixelRatio canvas sizing, box contrast |
| [docs/semantic-controls.md](docs/semantic-controls.md) | `<button>`, `<input type="range">` + `<output>`, labels, page structure |
| [docs/lazy-thumbnails-and-object-urls.md](docs/lazy-thumbnails-and-object-urls.md) | IntersectionObserver options, `createObjectURL`/`revokeObjectURL`, the MotionGuard library pattern |
| [docs/css-color-scheme-and-motion.md](docs/css-color-scheme-and-motion.md) | `prefers-color-scheme`, `prefers-reduced-motion`, `:focus-visible` |

## Examples (`examples/`)

| Folder | Shows | Test status |
|---|---|---|
| [examples/overlay-object-fit/](examples/overlay-object-fit/README.md) | Mapping 320×240 boxes onto a pillarboxed video and drawing at DPR 2 | Tested 2026-12-03, headless Chromium: 9/9 |
| [examples/lazy-thumbnails/](examples/lazy-thumbnails/README.md) | Lazy loading 50 thumbnails and revoking every object URL | Tested 2026-12-03, headless Chromium: 5/5 |

## Project links

- [`../../docs/README.md`](../../docs/README.md): architecture diagram
- [`../../docs/01-cv-pipeline.md`](../../docs/01-cv-pipeline.md) §4: settings to expose
- [`../../docs/04-indexeddb-storage.md`](../../docs/04-indexeddb-storage.md) §5–7: listing, thumbnails, deletion, settings
- [`../../docs/07-privacy-responsible-design.md`](../../docs/07-privacy-responsible-design.md) §2: UI checklist
- Axel's [`../ux-accessibility-designer/`](../ux-accessibility-designer/): flows, wireframes, `copy.md` (all strings)
