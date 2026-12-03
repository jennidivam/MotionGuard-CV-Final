# Example: status region, camera indicator, Stop with Esc

**Purpose:** a minimal, standalone page showing the accessible camera-on/off pattern from the `status-and-errors-a11y` skill:
- an empty `role="status"` region in the initial markup;
- a `role="alert"` for blocking errors;
- a colour + ● + text indicator and a `● ` title prefix;
- focus moves to Stop on start and back to Start on stop;
- Esc stops the camera; all tracks are stopped and `srcObject` is cleared;
- 44×44 targets, `:focus-visible`, `prefers-reduced-motion`, light and dark themes.

Background: [`../../docs/live-regions-and-status.md`](../../docs/live-regions-and-status.md), [`../../docs/camera-consent-and-transparency.md`](../../docs/camera-consent-and-transparency.md).

**Files:** `index.html` (the demo; strings from `../copy-starter.md`) and `test.js` (Playwright test).

**How to use it:** give it to Uma as the reference behaviour. QA can adapt `test.js` to the real `public/index.html`.

**Run it**
```bash
cd knowledge && python3 -m http.server 8103
```
```bash
NODE_PATH=$(npm root -g) node ux-accessibility-designer/examples/status-indicator-demo/test.js http://localhost:8103/ux-accessibility-designer/examples/status-indicator-demo/
```

**Test status:** Tested 2026-12-03 in headless Chromium (Playwright 1.63.0, chromium-1243): 31/31 checks passed, exit code 0.
- **Camera granted** (fake device):
  - The status region is empty at load, and no camera is requested on load.
  - The first Tab focuses Start Camera, whose box measured 135.6×44 px.
  - Enter starts the camera. The status reads "Camera on. Press Escape or Stop Camera to turn it off.", the indicator is visible and the title reads "● MotionGuard status demo".
  - Focus moves to Stop, with a solid outline. The video track's readyState is `live`.
  - Esc stops the camera: the track's readyState becomes `['ended']`, srcObject is null, the status reads "Camera off.", the indicator is hidden, the title is restored and focus is back on Start.
  - With reduced motion emulated, the computed `animation-name` is `none`. There were no page errors.
- **No permission UI** (fake device, no prompt): the browser rejected with `NotSupportedError`, and the generic message was shown in `role="alert"`.
- **Denied, stubbed:** `getUserMedia` was replaced by a stub that rejects with `NotAllowedError`. The "turned off for this site" message was shown. This tests the message mapping only.
- **No device:** `NotFoundError`, and "No camera was found…" was shown.

**Not tested:**
- **A real permission denial.** Chromium's `Browser.setPermission` set to `denied` through CDP didn't produce `NotAllowedError` here: with `--use-fake-ui-for-media-stream` the camera started anyway, and without that flag the result was `NotSupportedError`.
- **Screen-reader output.** The tests check DOM text and attributes, not actual speech: test with NVDA or VoiceOver.
- **Colour contrast.** The palette values weren't measured: check them with DevTools.
