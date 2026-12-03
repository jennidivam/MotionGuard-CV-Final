# 02 · No-network privacy test

**Purpose:** proves that MotionGuard sends nothing. It records every request from the page **and its dedicated workers** (`context.on('request')`), plus WebSockets. It fails on any of the following:
1. an off-origin request;
2. a non-GET request;
3. a request of type `fetch` / `xhr` / `eventsource` / `ping` / `websocket`;
4. **any** request after the load phase settled (the "active" phase). In the real app, the active phase is where you add Start Camera, detection, saving an event, and Stop.

**Files**
- `no-network.test.js`: the test.
- `fixture/good.html`: a static page plus a worker that only computes; must PASS.
- `fixture/leaky.html`: POSTs from the page and from a worker; must FAIL.
- `fixture/late.html`: an image beacon 2 s after load; must FAIL.
- `fixture/app.js`, `fixture/worker-local.js`, `fixture/worker-leak.js`: scripts the fixture pages load.

**How to run**
```bash
cd fixture && python3 -m http.server 8080 &
BASE_URL=http://127.0.0.1:8080/ PAGE=good.html node ../no-network.test.js
BASE_URL=http://127.0.0.1:8080/ PAGE=leaky.html node ../no-network.test.js   # expected FAIL
BASE_URL=http://127.0.0.1:8080/ PAGE=late.html node ../no-network.test.js    # expected FAIL
```
Optional: set `ACTIVE_MS` (default 3000) to change how long the active phase lasts.

**Limits** (see [`../../docs/03-network-worker-idb-testing.md`](../../docs/03-network-worker-idb-testing.md)):
- Requests the page makes at load (opencv.js, the worker script) are allowed only if they are same-origin GETs.
- Service-worker traffic is not covered; MotionGuard has no service worker.
- This test complements the CSP `connect-src 'self'` check; it does not replace it.

**Test status:** Tested 2026-12-03 (Chromium 158.0.8127.36, Playwright 1.63.0, local static server):
- `good.html`: `requests: 3 (load: 3, active: 0)` / `PASS no-network`, exit 0.
- `leaky.html`: FAIL, exit 1. Listed:
  - `[load] POST fetch http://127.0.0.1:8122/collect?event=motion`
  - `[load] POST fetch https://example.invalid/upload` (the worker's request was captured)
  - `…/#network-never-idle` (load never settled)
- `late.html`: `requests: 2 (load: 1, active: 1)`, FAIL `[active] GET image http://127.0.0.1:8122/pixel.gif?motion=1`, exit 1.
