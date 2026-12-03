# 04 · Chrome DevTools: memory, heap snapshots, IndexedDB

## Memory: is it leaking? (Sourced: "Fix memory problems")

- **Chrome Task Manager**:
  - Open it with Shift+Esc, or More tools → Task manager. Right-click the header and enable **JavaScript memory**.
  - *Memory footprint* is OS memory (it includes DOM nodes).
  - In the *JavaScript Memory* column, the live number in parentheses is the memory of reachable objects. "If this number is increasing, either new objects are being created, or the existing objects are growing."
- **Performance panel**:
  - Enable the **Memory** checkbox and record.
  - "Start and end your recording with a forced garbage collection" (the Collect garbage button).
  - A healthy page shows a sawtooth that returns to the same baseline. A leak shows the baseline rising.
- A leak is progressive growth. Memory bloat is using more than needed.

## Heap snapshots (Sourced: "Record heap snapshots")

- Open Memory → **Heap snapshot** → Take snapshot. "Taking a snapshot always starts with garbage collection."
- Snapshots show only objects reachable from the global object.
- **Comparison** view: compare two snapshots "before and after an operation. Confirm the presence and cause of a memory leak by inspecting the delta in freed memory and reference count."
- Retained size is the "memory that you can free by deleting an object and making its dependents no longer reachable".
- Useful filters include "Objects allocated between Snapshot 1 and Snapshot 2" and "Objects retained by detached nodes".
- Choose the **worker's JavaScript VM instance** in the instance list to snapshot the OpenCV worker, not the page.

### MotionGuard soak procedure (Design choice)
1. Start the camera, let detection run for 1 minute, then take snapshot 1 of the worker VM.
2. Run for 10 minutes and trigger several events, then take snapshot 2.
3. In the Comparison view, the `#Delta` for OpenCV wrapper objects (`Mat`, `MatVector`) must be ~0.
4. Wasm memory does not show up as normal JS objects. Track it as `WebAssembly.Memory` `buffer.byteLength` (or `cv.HEAPU8.length`), logged by the worker every N frames.
   - The JS API offers `grow()` and no way to shrink Memory, and every `grow()` detaches the old `buffer` (its `byteLength` becomes 0) (Sourced: MDN `WebAssembly.Memory.grow`). So re-read `memory.buffer` each time rather than caching it.
   - *Design choice:* the pass criterion is a **plateau** (no growth after warm-up), not a drop.
   - *Verify* which property exposes the heap in the vendored opencv.js build.
5. Stop: the camera light goes off; `page.workers()` / Sources → Threads no longer lists the worker if the design terminates it.

## IndexedDB in DevTools (Sourced: "View and change IndexedDB data")

- Open Application → **IndexedDB** → database → object store. You can see key-value pairs, *Total entries*, and the *Key generator value* (the next autoIncrement key).
- Click an index (for example `by_startedAt`) to sort the store by that index.
- **Data does not update in real time**: click Refresh, or Refresh database.
- Keys and values cannot be edited in the panel. Use the Console or a Snippet to run IDB code in the page context.
- **Delete**:
  - right-click a key-value pair → Delete;
  - **Clear object store**;
  - delete the database;
  - Application → Storage → **Clear site data**, which removes all storage for the origin.
- IndexedDB of cross-origin iframes is not shown. MotionGuard has none.

## Console during tests

Keep the Console open and filter on **Errors**. Note any CSP violation messages: a blocked `connect-src` is the CSP doing its job, and it is also a bug to report.

## Sources
- https://developer.chrome.com/docs/devtools/memory-problems
- https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots
- https://developer.chrome.com/docs/devtools/storage/indexeddb
- https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow
- Project skill: `.claude/skills/devtools-debugging/SKILL.md`
