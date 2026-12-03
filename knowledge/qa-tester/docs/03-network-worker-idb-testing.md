# 03 · Testing workers, IndexedDB and "no network"

## Seeing every request (Sourced + Tested)

- `browserContext.on('request')`: "Emitted when a request is issued from any pages created through this context." (Playwright types)
  - **Tested 2026-12-03:** this also captures requests from a **dedicated worker**. A `fetch()` inside `worker-leak.js` to `https://example.invalid/upload` appeared in the log. See [`../examples/02-no-network-privacy`](../examples/02-no-network-privacy/).
- `page.on('websocket')` reports WebSockets.
- `page.workers()` lists dedicated workers and "does not contain ServiceWorkers". `page.on('worker')` fires when a dedicated worker is spawned. Use `worker.evaluate()` to inspect the worker's state.
- `request.resourceType()` gives `document`, `script`, `fetch`, `xhr`, `image`, `websocket`, `eventsource`, `ping`, and so on.

**MotionGuard rule** (Design choice, from `privacy-guardrails`): after load, the request count must stay **0** while the camera runs, detection runs, an event is saved and the camera stops. During load, only same-origin GETs are allowed.

### Two phases
1. Navigate with `waitUntil: 'load'`. Then wait for `waitForLoadState('networkidle', { timeout })`, and **record a timeout as a failure note instead of hanging**. A page that keeps sending never becomes idle; the leaky fixture proved this.
2. Mark the phase `active` and drive the app. Any request in this phase fails the test.

### Blocking instead of observing
`page.route('**/*', route => …)` can abort off-origin requests, so a leak cannot actually leave during a manual exploratory run.
- *Design choice:* the automated test **observes** rather than blocks, so it reports exactly what would have been sent.
- `context.setOffline(true)` is another useful check: the app must still work offline once loaded.

## Workers

- **Message traffic:** wrap `Worker.prototype.postMessage` in `addInitScript` to log the message types the main thread sends. In the worker, use `worker.evaluate()`. Assert that the protocol from the `worker-protocol` skill is followed: `init` → `ready`, one frame in flight, `result` per frame.
- **Transfers:** after `postMessage(msg, [buffer])`, the sender's `ArrayBuffer.byteLength` is `0` (Sourced: MDN Transferable objects). Assert this to prove frames are transferred, not copied.
- **Termination:** after Stop or page hide, `page.workers().length` should drop back. *Verify* the timing; poll rather than asserting immediately.

## IndexedDB

- Read state through `page.evaluate`:
  - open **without a version** to get the current one;
  - read `objectStoreNames`, `indexNames` and `count()`;
  - follow a cursor to one record.
  - See `inspect()` in [`../examples/03-indexeddb-assert`](../examples/03-indexeddb-assert/).
- **Atomicity:** event count must equal snapshot count. An unhandled request error or `abort()` rolls the whole transaction back (Sourced: MDN Using IndexedDB). A mutation that drops the snapshot write fails the test.
- **Reset:** `indexedDB.deleteDatabase(name)` → `success`. If another connection does not close on `versionchange`, the request gets `blocked` and stays pending until every connection closes (Sourced: MDN deleteDatabase). Test that the app closes its own connection on `versionchange`.
- **Isolation:** each Playwright `browser.newContext()` starts with empty storage, so tests do not leak data into each other. *Verify* if you reuse a persistent context.
- **Upgrade test:** seed v1 in one page, then load a page that opens v2. Assert that the migration ran and existing events survived.

## Sources
- https://playwright.dev/docs/api/class-browsercontext (on('request'), setOffline; bundled types.d.ts)
- https://playwright.dev/docs/api/class-page (on('websocket'), on('worker'), workers(), route)
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/deleteDatabase
- https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
