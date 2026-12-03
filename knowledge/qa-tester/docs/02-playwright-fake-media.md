# 02 · Playwright with a fake camera (Chromium)

## Launch flags (Sourced: Chromium source)

| Switch | Source text |
|---|---|
| `--use-fake-device-for-media-stream` | `media_switches.cc`: "Use fake device for Media Stream to replace actual camera and microphone." |
| `--use-fake-ui-for-media-stream` | `content_switches.cc`: "Bypass the media stream infobar by selecting the default device for media streams (e.g. WebRTC). Works with --use-fake-device-for-media-stream." The same comment says to prefer `--auto-accept-camera-and-microphone-capture`, "which does not interact with screen/tab capture". |
| `--auto-accept-camera-and-microphone-capture` | `content_switches.cc`: nearly identical to the fake-UI switch, but does **not** affect screen capture. |
| `--use-file-for-fake-video-capture=<path>` | `media_switches.cc`: "Use an .y4m file to play as the webcam." Use it for deterministic motion clips (still clip = negative case). |

```js
const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const context = await browser.newContext();
await context.grantPermissions(['camera'], { origin: 'http://127.0.0.1:8080' });
```

## Permissions (Sourced: Playwright API)

- `browserContext.grantPermissions(permissions, { origin })` accepts `'camera'`. The docs warn: "Supported permissions differ between browsers, and even between different versions of the same browser. Any permission may stop working after an update."
- `browserContext.clearPermissions()` removes the grant. Use a context **without** the grant (and without the fake-UI switch) to test the denied path.
  - *Verify:* the exact error name you get depends on the browser's prompt handling. Assert on the app's status text, and record the observed `err.name`.

## Patterns that worked (Tested 2026-12-03, Chromium 158.0.8127.36, Playwright 1.63.0)

- **Count `getUserMedia` calls** with `page.addInitScript`, which runs before any page script. Assert 0 before Start. See [`../examples/01-camera-smoke`](../examples/01-camera-smoke/).
- **Check track state** through a test hook (`window.__lastStream`):
  - after Start, `getVideoTracks().map(t => t.readyState)` is `['live']`;
  - after Stop, every track is `'ended'`.
  - `MediaStreamTrack.stop()` sets `readyState` to `ended` (Sourced: MDN `MediaStreamTrack.stop`).
- **Wait on UI, not time:** `page.getByRole('status').filter({ hasText: 'Camera on' }).waitFor()`.
- The fake device delivers frames, so `video.play()` resolves and a worker can receive real `ImageData`. *Verify for detection tests:* the default fake pattern moves, so do not expect "no motion" on it. Use a still `.y4m` for the negative case.

## Pitfalls

- Using the Playwright **library** (`require('playwright')`) rather than `@playwright/test` keeps the tests dependency-free in cloud sessions, where it is preinstalled. *Design choice.*
- The launch flags are Chromium-only. Firefox has its own prefs (`media.navigator.streams.fake`) — *Verify* before using them.
- Serve the page over HTTP on `127.0.0.1` (worked in every example here), not `file://` (project convention).

## Sources
- https://raw.githubusercontent.com/chromium/chromium/main/media/base/media_switches.cc
- https://raw.githubusercontent.com/chromium/chromium/main/content/public/common/content_switches.cc
- https://playwright.dev/docs/api/class-browsercontext (grantPermissions, clearPermissions; read from the bundled `playwright-core/types/types.d.ts` because the site was unreachable from the session)
- https://playwright.dev/docs/api/class-page (addInitScript, getByRole)
- https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
