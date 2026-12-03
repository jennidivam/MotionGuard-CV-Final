# 01 · Versioned databases and `onupgradeneeded` migrations

## Opening a database

**Sourced** ([IDBFactory.open()](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open)):

- `indexedDB.open(name, version)` returns an `IDBOpenDBRequest` immediately. The work happens asynchronously. It *"may trigger upgradeneeded, blocked or versionchange events."*
- On success, `request.result` is the `IDBDatabase` connection.
- If `version` is omitted and the database exists, it opens at its current version. If it doesn't exist, it is created at **version 1**.
- `open()` throws `TypeError` if `version` is not a number greater than zero.

**Sourced** ([Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)):

- *"The version of the database determines the database schema."*
- Creating the database, or opening it with a **higher** version, fires `upgradeneeded`. *"`onupgradeneeded` is the only place where you can alter the structure of the database"*: create/delete object stores and indexes.
- *"Attempting to upgrade between numbers that round to the same integer will not fire an onupgradeneeded event."* So always use whole numbers.
- If `upgradeneeded` completes, `success` fires next.
- Changing an existing store's `keyPath` means deleting and recreating the store, and *"this will delete the information in the object store!"* Read the data out first if you need it.

**Sourced** ([createObjectStore()](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/createObjectStore), [createIndex()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex)): both can only be called inside a `versionchange` transaction (i.e. in `onupgradeneeded`). Otherwise they throw `InvalidStateError`. Creating a store whose name already exists throws `ConstraintError`.

## MotionGuard migration pattern (Design choice)

Use `event.oldVersion` with a **fall-through `switch`**, so a fresh install runs every step and an existing user only runs the missing ones:

```js
req.onupgradeneeded = (event) => {
  const db = req.result;
  const tx = req.transaction;               // the versionchange transaction
  switch (event.oldVersion) {
    case 0: {                               // new install → v1
      const events = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
      events.createIndex('by_startedAt', 'startedAt');
      db.createObjectStore('snapshots', { keyPath: 'eventId' });
      db.createObjectStore('settings', { keyPath: 'key' });
    }
    // falls through
    case 1:                                 // v1 → v2
      tx.objectStore('events').createIndex('by_peakRatio', 'peakRatio');
  }
};
```

Rules:

1. Never edit an old `case`; add a new one. Released versions are history.
2. **Never lower `DB_VERSION`.** Opening with a lower version than the stored one fails with a `VersionError` (see [04](04-blocked-upgrades-and-recovery.md)).
3. To reach an existing store during an upgrade, use `request.transaction.objectStore(name)`. Don't start a new transaction.
4. Data transforms during an upgrade (e.g. back-filling a new field) use cursors on that same versionchange transaction.

Tested example: [`../examples/01-versioned-open-and-blocked/`](../examples/01-versioned-open-and-blocked/).

## Sources

- https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/createObjectStore
- https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex
