# Webcam & media knowledge (Camila)

Read this folder before answering. Prefer these notes over memory. Each note labels claims **Sourced** (with link), **Design choice** or **Observed/Verify**, and ends with its official sources.

## Reference notes (`docs/`)

| Note | Covers |
|---|---|
| [01 · getUserMedia and constraints](docs/01-getusermedia-and-constraints.md) | The call, `ideal` vs `min/max/exact`, `OverconstrainedError`, `getSettings`, `enumerateDevices`, attaching to `<video>` |
| [02 · Permissions and errors](docs/02-permissions-and-errors.md) | Every rejection name → meaning → user message; never-settling prompt; `permissions.query({name:'camera'})` |
| [03 · Camera lifecycle](docs/03-camera-lifecycle.md) | State machine, track `ended`, stop every track + `srcObject = null`, `pagehide`/`visibilitychange`, rVFC frame loop with back-pressure, `toBlob` snapshot |
| [04 · Browser security](docs/04-browser-security.md) | Secure contexts, top-level/iframe rules, Permissions-Policy `camera`, mandatory indicators, user activation (click-only is a design choice) |

## Tested examples (`examples/`)

Run any of them with `cd knowledge && python3 -m http.server 8101`, open the URL given in its README, and click the button.

| Example | Shows | Test status |
|---|---|---|
| [01-start-stop-camera](examples/01-start-stop-camera/) | `camera.js`: click-only start, error→message map, OverconstrainedError fallback, `ended`, stop all tracks, `pagehide`, insecure-context check | Tested 2026-12-03, headless Chromium 158, fake camera: all scripted scenarios behaved as documented; NotReadableError/AbortError/SecurityError not run |
| [02-frame-grab-and-snapshot](examples/02-frame-grab-and-snapshot/) | rVFC loop at 10 fps with one frame in flight against a slow consumer; JPEG snapshot | Tested 2026-12-03, headless Chromium 158, fake camera: pass |

## Project docs and official links

- [`../../docs/02-webcam-capture.md`](../../docs/02-webcam-capture.md): getUserMedia, errors, stop, frame loop
- [`../../docs/06-troubleshooting.md`](../../docs/06-troubleshooting.md) §1: camera permission problems
- [`../../docs/07-privacy-responsible-design.md`](../../docs/07-privacy-responsible-design.md): opt-in and Stop requirements
- MDN getUserMedia: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- Record here: `browser-notes.md` (observed behaviour per real browser; not yet created)
