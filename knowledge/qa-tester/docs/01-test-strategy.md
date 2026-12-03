# 01 · Test strategy for MotionGuard

MotionGuard is a static page. It uses the camera, runs an OpenCV.js Wasm worker, and stores data in IndexedDB. There is no server logic to unit-test, so most risk is in browser behaviour. This note fixes **what** Quinn tests, **with what**, and **in what order**.

## 1. Risk-ordered test layers

| # | Layer | What it proves | Tool | Example |
|---|---|---|---|---|
| 1 | **Privacy** | camera only after Start; Stop ends every track; zero requests after load; no off-origin or non-GET requests | Playwright + fake camera, request log | [`../examples/01-camera-smoke`](../examples/01-camera-smoke/), [`../examples/02-no-network-privacy`](../examples/02-no-network-privacy/) |
| 2 | **Storage contract** | DB version and stores, event + snapshot saved atomically, JPEG Blob, delete-all works | Playwright `page.evaluate` | [`../examples/03-indexeddb-assert`](../examples/03-indexeddb-assert/) |
| 3 | **Pipeline correctness** | still scene → no event; moving object → event with a box inside the frame | Playwright + `--use-file-for-fake-video-capture` (.y4m) | (to write in `tests/`) |
| 4 | **Memory** | Wasm and JS heap plateau over a 10-minute soak; no Mat leak | DevTools Task Manager, Memory, Performance; see [04](04-devtools-memory-idb.md) | manual + scripted |
| 5 | **Errors & a11y** | every getUserMedia error name gets its message; status region announces; keyboard Stop | Playwright, manual screen-reader pass | `media-lifecycle`, `status-and-errors-a11y` skills |
| 6 | **Deploy** | live headers (CSP, Permissions-Policy, `application/wasm`), HTTPS, works on the live URL | `curl -sI`, [netlify verify-headers script](../../netlify-docs-expert/examples/03-verify-headers/) | `docs/05` §7 |

*Design choice:* run layers 1 and 2 on every change. They are fast and need no real camera. Layers 3–4 run before a release, and layer 6 after each production deploy.

## 2. Principles

- **Test the contract, not the implementation.** Assertions come from the skills `privacy-guardrails`, `idb-contract`, `worker-protocol` and `media-lifecycle`. When a contract changes, the test changes in the same task.
- **Every test must be able to fail.** Before you trust a new test, run it once against a deliberately broken copy (a mutation check). Each example in this folder records its mutation result.
- **Fake inputs are a known substitute.** The Chromium fake camera produces a synthetic pattern (Sourced: `media_switches.cc`, see [02](02-playwright-fake-media.md)). It proves the lifecycle, not image quality. Detection accuracy needs a `.y4m` clip, and you should also do a short manual run with a real webcam. Record which one you used.
- **One browser first, others noted.** Chromium is the automated target. Firefox and Safari are manual checks; record them as such, or as "Not run".
- **Secure context.** `getUserMedia` requires a secure context (Sourced: MDN getUserMedia). Serve over HTTPS or `http://localhost` / `127.0.0.1`; `127.0.0.1` worked in the examples here (Tested 2026-12-03). Do not use `file://` (project convention: workers are not served normally from it) or a LAN IP over plain http (not secure per MDN Secure contexts).

## 3. Release gate (summary)

A release is "pass" only when all of the following hold:
- layers 1–2 pass;
- layer 3 detects the scripted motion and nothing on the still clip;
- the soak heap plateaus;
- layer 6 passes on the live URL.

Anything not run is listed as **Not run: reason** in `../test-results.md`; see [05](05-honest-results.md).

## Sources
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
- https://raw.githubusercontent.com/chromium/chromium/main/media/base/media_switches.cc
- https://playwright.dev/docs/api/class-browsercontext
- https://developer.chrome.com/docs/devtools/memory-problems
- Project: `docs/02-webcam-capture.md`, `docs/05-netlify-deployment.md` §7, `docs/07-privacy-responsible-design.md` §5
