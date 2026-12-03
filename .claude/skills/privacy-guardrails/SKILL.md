---
name: privacy-guardrails
description: "MotionGuard's non-negotiable privacy and scope rules (browser-only, no network transmission, camera only after Start, Stop releases every track). Use for any MotionGuard design, code, review, test or doc task."
user-invocable: false
---

# Privacy guardrails (SK-01)

Source: `docs/07-privacy-responsible-design.md`, `docs/05-netlify-deployment.md` §3.

## Hard rules: reject any plan or code that breaks one

1. **Browser-only, static.** No backend, serverless/edge function, API server, database server, cloud ML, account system or API key. Netlify serves static files from `public/` and nothing else.
2. **Frames and events never leave the device.** No `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon` or form post carrying frames, snapshots, boxes, events or settings. The only network traffic is the initial same-origin load of static files.
3. **No third parties.** No CDN scripts, web fonts, analytics, telemetry, error-reporting services or remote images. OpenCV.js is self-hosted under `public/vendor/opencv-4.13.0/`.
4. **Camera only after an explicit click on "Start Camera".** Never call `getUserMedia` on page load. `audio: false` always.
5. **Visible camera state.** While the camera is on, show a colour + icon + text "Camera ON, detecting motion locally" indicator. Remove it on stop.
6. **Stop means stop.** Stop calls `track.stop()` on every track, sets `video.srcObject = null`, tells the worker to free its Mats. Also stop on `pagehide` and on track `ended`.
7. **User controls stored data.** Per-event delete, "Delete all data" (`indexedDB.deleteDatabase`), snapshots can be switched off. A retention limit is optional and not in v1 (Design choice).
8. **Honest scope.** MotionGuard detects pixel change. It does not recognise faces or people and is not a security or safety system. Never claim otherwise in UI or docs.
9. **Enforced by headers.** CSP `connect-src 'self'` and `Permissions-Policy: camera=(self), microphone=(), geolocation=()` stay in `netlify.toml` (the only headers file; there is no `public/_headers`). Also keep `X-Frame-Options: DENY` next to CSP `frame-ancestors 'none'`, and `media-src 'self' blob: mediastream:` (camera and demo streams). Check locally with `python3 scripts/serve-local.py`, which applies the same headers.

## Quick self-check before handing off

- `grep -rnE "fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon" public/` finds nothing that sends data (loading same-origin static files is fine, but justify it).
- No `<script src="http`, no `@import url(http`, no `fonts.googleapis`.
- `getUserMedia` appears only inside the Start handler path.

If a request conflicts with these rules, do not implement it. Report the conflict in your HANDOFF to the orchestrator.
