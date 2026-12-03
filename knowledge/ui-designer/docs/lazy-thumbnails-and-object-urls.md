# Lazy thumbnails with IntersectionObserver and object URLs

Reference notes for Uma. Tested pattern in `../examples/lazy-thumbnails/`.

## IntersectionObserver (Sourced, [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API))

- Use case listed by MDN: *"Lazy-loading of images or other content as a page is scrolled."*
- `new IntersectionObserver(callback, { root, rootMargin, threshold })`. `root` is the scroll container (default: viewport). `rootMargin` grows/shrinks the root box (e.g. `"200px 0px"` to start loading just before an item scrolls in). `threshold` is the visible fraction(s) that trigger the callback.
- The callback gets entries. Check `entry.isIntersecting`. Call `observer.unobserve(target)` once an item is loaded, and `observer.disconnect()` when the list is torn down.

## Object URLs (Sourced, [MDN revokeObjectURL](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static))

- `URL.createObjectURL(blob)` gives a `blob:` URL usable as `<img src>`. `URL.revokeObjectURL(url)` *"releases an existing object URL … Call this method when you've finished using an object URL to let the browser know not to keep the reference to the file any longer."*
- Revoking an invalid or already-revoked URL *"does nothing"*, so double revoke is safe.
- Until revoked, the Blob stays alive in memory. Showing 500 snapshots without revoking holds all 500 Blobs.

## MotionGuard pattern (Design choice)

1. Render list items with metadata only (from `db.listEvents`), with an empty `<img>` and fixed size (avoid layout shift).
2. Observe each item. On intersect: `const url = await db.getSnapshotURL(db, id)`, set `img.src = url`, store the URL in a `Map(id → url)`, `unobserve`.
3. When an item is removed (delete event, page change, clear): `URL.revokeObjectURL(map.get(id))`, `map.delete(id)`.
4. On full re-render or page hide: revoke all, `observer.disconnect()`.
5. Debug check: `created − revoked` equals the number of visible loaded thumbnails.

Native `loading="lazy"` on `<img>` doesn't help here: the bytes come from IndexedDB, not a URL, so the code must decide when to read them.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API
- https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static
