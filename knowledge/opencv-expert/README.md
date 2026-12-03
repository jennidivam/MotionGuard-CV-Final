# OpenCV.js knowledge: Iris (`opencv-expert`)

**Read this folder before answering. Prefer these notes over memory;** if a note and memory disagree, trust the note (and its source link). If a note is wrong or missing, say so in your HANDOFF.

## docs/: reference notes (official sources linked in each)
| Topic | Note |
|---|---|
| Loading opencv.js 4.13.0, waiting for `cv` (thenable pitfall), CSP, heap size | [docs/loading-and-init.md](docs/loading-and-init.md) |
| Frame differencing and running-average background | [docs/frame-differencing.md](docs/frame-differencing.md) |
| Background subtraction (MOG2, shadows = 127) | [docs/background-subtraction.md](docs/background-subtraction.md) |
| Thresholding | [docs/thresholding.md](docs/thresholding.md) |
| Morphology (open, dilate, kernels) | [docs/morphology.md](docs/morphology.md) |
| Contours and bounding boxes | [docs/contours-and-bounding-boxes.md](docs/contours-and-bounding-boxes.md) |
| `cv.Mat` cleanup and measuring the Wasm heap | [docs/mat-cleanup.md](docs/mat-cleanup.md) |

Project-wide research: [`docs/01-cv-pipeline.md`](../../docs/01-cv-pipeline.md), [`docs/03-opencv-wasm-workers.md`](../../docs/03-opencv-wasm-workers.md) §4. Worker loading/transfer is owned by [`../wasm-worker-expert/`](../wasm-worker-expert/README.md).

## examples/: tested, runnable
| Example | Shows | Test status |
|---|---|---|
| [01-frame-differencing](examples/01-frame-differencing/) | full pipeline: gray → blur → absdiff/running average → threshold → open/dilate → contours → boxes; reusable `motion-pipeline.js` (worker-safe) | **Passed** 2026-12-03 |
| [02-mog2-background-subtraction](examples/02-mog2-background-subtraction/) | MOG2 learning, 255 vs 127 shadow, threshold removes shadows, `mog2.delete()` | **Passed** 2026-12-03 |
| [03-mat-cleanup](examples/03-mat-cleanup/) | correct vs leaky per-frame code, measured with `cv.HEAPU8.length` | **Passed** 2026-12-03 |
| `shared/synthetic.js` | deterministic synthetic frames (no camera needed) | used by all |

Tests ran in headless Chromium 158 (Playwright 1.63) over `http://127.0.0.1`, with the official opencv.js 4.13.0 copied to `examples/opencv.js`.

## Running the examples
`opencv.js` (10.9 MB) is **not committed** (see `.gitignore`). Download the official build once:
```bash
curl -L -o /tmp/ocv.zip https://github.com/opencv/opencv/releases/download/4.13.0/opencv-4.13.0-docs.zip
```
```bash
unzip -j -o /tmp/ocv.zip '*js/bin/opencv.js' -d knowledge/opencv-expert/examples/
```
```bash
sha256sum knowledge/opencv-expert/examples/opencv.js
```
Expected: `63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0` (10,964,323 bytes). Then serve and open in a browser:
```bash
cd knowledge/opencv-expert/examples && python3 -m http.server 8000
```
Open `http://localhost:8000/01-frame-differencing/`. Each page prints a JSON result with `"pass": true|false` and sets `window.__result` / `window.__done` for automated tests.

## Working notes
Add `tuning-notes.md` here with measured parameter results (threshold, blur, minArea, fps) from real webcams.
