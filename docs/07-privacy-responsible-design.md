# 07 · Privacy and Responsible Design

MotionGuard points a camera at a room. That is sensitive. The design goal: **the user is always in control, always informed, and their images never leave their device.**

---

## 1. Principles and how each is enforced

| Principle | How MotionGuard enforces it | How to verify |
|---|---|---|
| **Explicit opt-in** | `getUserMedia` is called **only** inside the *Start Camera* click handler. Never on load. `audio: false`. | Load the page in a fresh profile: no permission prompt appears until Start is clicked |
| **Clear "camera active" state** | A persistent, high-contrast **"● Camera ON, detecting motion locally"** badge, a red border on the preview, the tab `<title>` prefixed with "● ", plus the browser's own mandatory indicator (MDN: browsers *must* display an in-use indicator) | Screenshot shows badge. Badge disappears on Stop |
| **Easy Stop** | A large *Stop Camera* button, always visible while active, keyboard reachable, and `Esc` shortcut. Stops **every** track and clears `srcObject` | OS camera light turns off within ~1 s |
| **Local processing only** | Frames go `<video>` → canvas → Web Worker → OpenCV.js (Wasm sandbox). There is no `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` anywhere in the code | `grep -rE "fetch\(|XMLHttpRequest|WebSocket|sendBeacon" public/js` returns nothing (except same-origin script loading) |
| **Network cannot leak data** | CSP `connect-src 'self'`, no third-party scripts, fonts, analytics or CDNs. OpenCV.js is self-hosted | DevTools → Network during a 5-min session: only same-origin static files at load, **zero requests afterwards** |
| **Local storage, user-controlled** | Events and snapshots in IndexedDB on this device/origin. Per-event delete, "Delete all data" button (`indexedDB.deleteDatabase`), snapshots toggle (retention limit is optional and not in v1), snapshots can be turned off entirely (metadata-only mode) | DevTools → Application → IndexedDB shows exactly what is stored |
| **Data minimisation** | Snapshots are downscaled JPEGs, only at event start (not continuous video). No recording. No automatic retention in v1 (user deletes per event or resets app data) | Check `bytes` field in `snapshots` store |
| **Honest scope** | UI says: "Detects pixel changes. Not face recognition, not person identification, not a security system." | Text present on page |
| **Least privilege** | `Permissions-Policy: camera=(self), microphone=(), geolocation=()` | Response headers |

## 2. UI requirements (checklist)

- [ ] Before Start: a short notice. *"MotionGuard uses your webcam only after you press Start. Video is analysed on this device and never uploaded. Saved events stay in this browser until you delete them."*
- [ ] Start button label states the consequence: **"Start Camera"** (not "Go").
- [ ] Status region with `role="status"` / `aria-live="polite"` announcing *Camera on*, *Camera off*, *Motion detected*, *Event saved*, and errors.
- [ ] Indicator uses **colour + icon + text** (not colour alone) for accessibility.
- [ ] Stop button is a real `<button>`, focusable, at least 44×44 px, and visible without scrolling while the camera is on.
- [ ] Camera stops automatically on `pagehide`. Optionally also when the tab is hidden (setting).
- [ ] Snapshots toggle (default **on** for the demo, clearly labelled) (a retention selector is optional, not in v1).
- [ ] "Delete all data" asks for confirmation and states it cannot be undone.
- [ ] Shared/public computer warning: "Anyone using this browser profile can open the event library."
- [ ] No camera use in hidden iframes. `X-Frame-Options: DENY` / `frame-ancestors 'none'`.

## 3. Things MotionGuard deliberately does **not** do

* No face detection, recognition, person re-identification, emotion/age/gender inference.
* No continuous video recording, no audio.
* No cloud sync, accounts, analytics, telemetry, error-reporting service or API keys.
* No sharing or upload buttons. Export (if added) creates a **local** download file.
* No background running after the tab closes. No auto-start on next visit.

## 4. Ethical and legal notes for the report

* **Consent of others:** people who walk into the camera's view have not consented. Advise users to point it only at spaces they control and to inform others (household members, roommates). Recording others may be regulated locally.
* **Not for covert monitoring** of partners, employees or children. State this in the About section.
* **False positives/negatives:** lighting changes, pets and screens cause false alarms. A still person may not be detected. Do not rely on it for safety.
* **Local data is still data:** IndexedDB is not encrypted by the app. Anyone with access to the unlocked browser profile can view snapshots. The "Delete all" button and per-event delete reduce exposure.

## 5. Privacy verification script for the demo

1. Fresh Chrome profile → open site → **no prompt** appears.
2. DevTools → Network → *Preserve log* on → click **Start Camera** → Allow.
3. Walk past → event appears with snapshot → **Network shows no new requests**.
4. Application → IndexedDB → `motionguard` → `events` and `snapshots` contain the event.
5. Click **Stop Camera** → badge disappears, OS camera light off. Console check: `srcObject === null`.
6. Click **Delete all data** → IndexedDB database gone (Refresh in DevTools).

## Sources

* MDN, getUserMedia (privacy & security, indicators, Permissions Policy): https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
* MDN, MediaStreamTrack.stop(): https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop
* MDN, Permissions-Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy
* MDN, Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
* MDN, Storage quotas and eviction (private browsing, per-origin storage): https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
* WebAssembly security model: https://webassembly.org/docs/security/
* Netlify custom headers: https://docs.netlify.com/manage/routing/headers/
