# 02 · Object stores, keys, indexes and cursors

## Object stores and keys

**Sourced** ([createObjectStore()](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/createObjectStore), [Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)):

| Option | Effect |
|---|---|
| `keyPath: 'id'` | **In-line keys**: the key is read from the value's `id` property. `keyPath` may also be an array (compound key). |
| no `keyPath` | **Out-of-line keys**: you pass the key as the second argument of `add`/`put`. |
| `autoIncrement: true` | A key generator supplies keys. *"The current number of a key generator is always set to 1 when the object store … is first created"* and it **never decreases**, even after deleting records or clearing the store (only an aborted transaction reverts it). |

`autoIncrement: true` with an empty-string or array `keyPath` throws `InvalidAccessError`.

**Sourced** ([IDBObjectStore.add()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/add)):

- `add` fails with `ConstraintError` if a record with that key already exists. Use `put` to insert-or-replace.
- `request.result` is the new record's key (the generated `id` for MotionGuard events).
- `DataError` if you pass a key to a store with in-line keys or a key generator, or the key path doesn't yield a valid key.
- `ReadOnlyError` in a `readonly` transaction. `TransactionInactiveError` if the transaction is no longer active. `DataCloneError` if the value can't be structured-cloned.
- *"The success event is only triggered when the transaction has been successfully queued"*. Listen for the transaction's `complete` to know the write is durable.

## Indexes

**Sourced** ([createIndex()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex)): `store.createIndex(name, keyPath, { unique, multiEntry })`, only during an upgrade.

- `unique: true` rejects a second record with the same index value.
- `multiEntry: true` indexes each element of an array value (not allowed with an array `keyPath`, which throws).
- Records missing the indexed property are still stored. They just don't appear in that index ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)).

MotionGuard (Design choice): `events.by_startedAt` (non-unique, `Date.now()` numbers) for the timeline. A `by_peakRatio` index is only a possible future v2 (not implemented; DB_VERSION is 1).

## Key ranges and cursors

**Sourced** ([IDBKeyRange](https://developer.mozilla.org/en-US/docs/Web/API/IDBKeyRange), [IDBIndex.openCursor()](https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/openCursor)):

- `IDBKeyRange.lowerBound(x[, open])`, `upperBound(y[, open])`, `bound(x, y[, lowerOpen, upperOpen])`, `only(z)`. `open = true` excludes the bound.
- `index.openCursor(range, direction)`. A `null`/omitted range means all records. `direction` is `'next'` (default), `'nextunique'`, `'prev'`, `'prevunique'`.
- In `onsuccess`, `request.result` is the cursor or `null` at the end. `cursor.value`, `cursor.continue()`, `cursor.delete()` (in `readwrite`).

## MotionGuard queries (Design choice; tested in example 02)

```js
// Newest 50 events, then the next page strictly older than the last one shown.
const range = before === Infinity ? null : IDBKeyRange.upperBound(before, true);
index('by_startedAt').openCursor(range, 'prev');

// Retention: everything older than the cutoff (readwrite: cursor.delete()).
index('by_startedAt').openCursor(IDBKeyRange.upperBound(Date.now() - days * 864e5));
```

Use `getAll()` only for small stores. Cursors let you stop after `limit` records and keep memory flat.

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/createObjectStore
- https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/add
- https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex
- https://developer.mozilla.org/en-US/docs/Web/API/IDBKeyRange
- https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/openCursor
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
