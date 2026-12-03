# 03 · Transactions and Blob snapshots

## Modes

**Sourced** ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)): `readonly`, `readwrite`, and `versionchange`. The last is only created by `open()` with a higher version. `db.transaction(['events','snapshots'], 'readwrite')` spans both stores, so all requests in it commit or roll back **together**.

## Lifetime and auto-commit

**Sourced** ([IDBTransaction](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction)):

> *"A transaction alternates between active and inactive states between event loop tasks. It's active in the task when it was created, and in each task of the requests' success or error event handlers. It's inactive in all other tasks, in which case placing requests will fail. If no new requests are placed when the transaction is active, and there are no other outstanding requests, the transaction will automatically commit."*

- `tx.commit()` starts committing without waiting for outstanding request events. It is normally not needed.
- Placing a request on an inactive transaction throws **`TransactionInactiveError`**. **Observed (example 02):** after `await`ing a 20 ms timer, `store.add()` on a store obtained earlier threw `TransactionInactiveError`, and `tx.objectStore()` on the finished transaction threw `InvalidStateError`.

**Consequence (Design choice, tested in example 02):** never `await` non-IndexedDB work (`canvas.toBlob`, `fetch`, timers) between requests of one transaction. Produce the snapshot Blob first, **then** open the transaction.

## Events, errors and abort

**Sourced** ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)):

- A transaction receives `error`, `abort` and `complete`.
- Error events **bubble**: request → transaction → database.
- *"The default behavior of an error is to abort the transaction in which it occurred. Unless you handle the error by first calling stopPropagation() on the error event then doing something else, the entire transaction is rolled back."* If you don't handle an error, or you call `abort()`, the transaction rolls back and `abort` fires on it.
- **Observed (example 02, Chromium 158):** a `ConstraintError` handler that calls only `stopPropagation()` still **aborted** the transaction; one that called **`event.preventDefault()`** let it **complete**, and the other write in it was kept. So, contrary to the MDN wording above, `preventDefault()` is what stops the abort. MotionGuard's db.js calls `event.preventDefault()` (plus `stopPropagation()` if a db-level handler must not also see it) when it deliberately recovers from an expected request error.
- `tx.abort()` rolls back explicitly. Every request in the transaction is undone; nothing is half-written.
- Wait for **`complete`** before telling the user "Event saved", because `add`'s `success` only means queued ([add()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/add)).

```js
function done(tx) {                     // promise that settles with the transaction
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
  });
}
```

## Storing Blobs

**Sourced:** IndexedDB stores values with the structured clone algorithm. `Blob`/`File` values are storable ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)). Values that can't be cloned throw `DataCloneError` ([add()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/add)).

**Sourced** ([HTMLCanvasElement.toBlob()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob)): `canvas.toBlob(callback, 'image/jpeg', 0.8)`. Quality 0–1 applies to lossy formats. Unsupported types fall back to `image/png`. The callback may receive `null` if the image can't be created. Check for it.

MotionGuard layout (Design choice): metadata in `events`, JPEG in `snapshots` keyed by `eventId`. Listing the timeline never loads image bytes.

## Displaying a stored Blob: object URLs

**Sourced** ([URL.createObjectURL()](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static), [URL.revokeObjectURL()](https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static)):

- `URL.createObjectURL(blob)` returns a `blob:` URL usable as `<img src>`. Each one *"has the potential to create memory leaks"* until released.
- `URL.revokeObjectURL(url)` releases it. Revoking an invalid or already-revoked URL does nothing.

Rule: whoever creates the URL revokes it when the `<img>` leaves the DOM (or in `img.onload` if the image is shown once).

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction
- https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/add
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
- https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static
