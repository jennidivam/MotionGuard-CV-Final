# 01 · Camera smoke test (fake camera)

**Purpose:** checks the three camera rules in `privacy-guardrails`. The test asserts that:
- no `getUserMedia` call happens before **Start Camera**;
- Start gives exactly one `live` video track and no audio track;
- **Stop Camera** ends every track and clears `video.srcObject`.

The test drives a synthetic Chromium camera, so it needs no webcam and shows no prompt.

**Files**
- `camera-smoke.test.js`: Playwright (library API) test.
- `fixture/index.html`: a minimal stand-in for MotionGuard's camera controls. When `public/` exists, point `BASE_URL` at the real app instead. The real app must expose the same button names, a `role="status"` region, and a test hook equivalent to `window.__lastStream`.

**How to run**
```bash
cd fixture && python3 -m http.server 8080 &      # http://127.0.0.1 is a secure context
BASE_URL=http://127.0.0.1:8080/ node ../camera-smoke.test.js
```
Prints `PASS camera-smoke` (exit 0) or `FAIL camera-smoke: <reason>` (exit 1).

**How it works:**
- `--use-fake-device-for-media-stream` swaps the camera for a synthetic one.
- `--use-fake-ui-for-media-stream` auto-selects the default device instead of showing the prompt.
- `context.grantPermissions(['camera'], {origin})` grants the permission.
- An init script counts `getUserMedia` calls.

See [`../../docs/02-playwright-fake-media.md`](../../docs/02-playwright-fake-media.md).

**Test status:** Tested 2026-12-03 (Chromium 158.0.8127.36, Playwright 1.63.0, local static server):
- Against `fixture/`: `PASS camera-smoke`, exit 0.
- Mutation check against a copy with `t.stop()` removed from the Stop handler: `FAIL camera-smoke: all tracks ended after Stop, got live`, exit 1. The test catches a camera that is never released.
