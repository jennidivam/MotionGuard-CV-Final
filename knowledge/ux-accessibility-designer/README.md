# UX & accessibility knowledge (Axel)

Read this folder before designing flows, writing copy or auditing, and prefer these notes over memory.

## Reference notes (`docs/`)

| File | Covers |
|---|---|
| [docs/wcag-22-aa-checklist.md](docs/wcag-22-aa-checklist.md) | 1.4.1, 1.4.3, 1.4.11, 2.1.1, 2.4.7, 2.4.11, 2.5.8, 3.3.1, 3.3.3, 4.1.3 mapped to MotionGuard + audit procedure |
| [docs/live-regions-and-status.md](docs/live-regions-and-status.md) | `aria-live`, `role="status"` vs `role="alert"`, empty-region rule, throttling |
| [docs/camera-consent-and-transparency.md](docs/camera-consent-and-transparency.md) | What the browser guarantees vs what MotionGuard adds; consent flow |
| [docs/plain-language-errors.md](docs/plain-language-errors.md) | 3.3.1/3.3.3 basis and writing rules for messages |

## Examples (`examples/`)

| File | Shows | Test status |
|---|---|---|
| [examples/status-indicator-demo/](examples/status-indicator-demo/README.md) | Status region, camera indicator, focus handling, Esc to stop, error alerts | Tested 2026-12-03, Playwright + headless Chromium: 31/31 (real permission denial not reproducible; stubbed) |
| [examples/copy-starter.md](examples/copy-starter.md) | Keyed strings for status, indicator, camera and storage errors | Document; 5 strings exercised in the demo |

## Project links

- [`../../docs/07-privacy-responsible-design.md`](../../docs/07-privacy-responsible-design.md): principles, UI checklist, demo script
- [`../../docs/02-webcam-capture.md`](../../docs/02-webcam-capture.md) §1: camera error names
- [`../../docs/04-indexeddb-storage.md`](../../docs/04-indexeddb-storage.md) §9: storage errors
- WCAG 2.2 quick reference: https://www.w3.org/WAI/WCAG22/quickref/
- Deliverables (to be created by Axel): `flows.md`, `copy.md`, `wireframes.md`, `a11y-audit.md`, `usability-script.md`
