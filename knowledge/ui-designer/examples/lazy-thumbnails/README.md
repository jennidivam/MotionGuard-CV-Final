# Example: lazy thumbnails with IntersectionObserver, revoking object URLs

**Purpose:** show the event library without reading every snapshot from IndexedDB at once, and without leaking `blob:` URLs. Background: [`../../docs/lazy-thumbnails-and-object-urls.md`](../../docs/lazy-thumbnails-and-object-urls.md). It meets rule 7 of the `idb-contract` skill.

**Files**
- `lazy-thumbs.js`: `createThumbList(listEl, { getBlob, rootMargin })` returns `{ render, remove, clear, loadedCount }`.
- `test.html`: 50 items in a 300 px scroll box. A fake `getBlob` returns a 1×1 JPEG, and `URL.createObjectURL` and `revokeObjectURL` are wrapped to count calls.

**How to use it in MotionGuard**
```js
const thumbs = createThumbList(listEl, {
  getBlob: async id => (await getSnapshotBlob(id)),  // or adapt to db.getSnapshotURL
  rootMargin: '200px 0px',
});
thumbs.render(events.map(e => ({ id: e.id, label: `Motion at ${new Date(e.startedAt).toLocaleTimeString()}` })));
// after db.deleteEvent(db, id): thumbs.remove(id)   on page change / Delete all: thumbs.clear()
```
**Note:** the `idb-contract` API exposes `getSnapshotURL`, which returns a URL that has already been created. If you use it, put the returned URL in the map and still revoke it in `remove()` and `clear()`. The counting logic is the same.

**Run it:** serve `knowledge/` over http and open `ui-designer/examples/lazy-thumbnails/test.html`.

**Test status:** Tested 2026-12-03 in headless Chromium (Playwright 1.63.0): 5/5 checks passed.
- On first render only items 0, 1 and 2 were fetched (3 object URLs created).
- After scrolling to row 20, items 19–22 were fetched.
- `remove('20')` revoked exactly 1 URL.
- After that, created − revoked equalled the loaded count (8 − 1 = 7).
- `clear()` brought the counts to 8 created and 8 revoked, with an empty list.
- Not tested: real IndexedDB reads; memory measured in DevTools.
