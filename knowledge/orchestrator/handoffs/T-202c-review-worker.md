# REVIEW T-202c · opencv-expert (Iris) reviews cv-worker.js + detector.js (Wren) · approve-with-changes

Verified (real detector → worker → opencv.js → pipeline, real CSP): readiness via onRuntimeInitialized (549 ms); import order/paths; initMats on start/size change; freeMats on stop (13 → 0); settings and roi forwarded unchanged; boxes/warmup unchanged; readable OpenCV errors; dropped frames don't reset background; restart keeps settings. Mid-run threshold/minArea/roi changes take effect without warm-up; diff→mog2 = 15 warm-up frames then detection; watchdog restart resumes detection.

Findings (routed to Wren):
1. MAJOR cv-worker.js:123 + :41-46, detector.js:227-228: Emscripten abort() after ready → `failed` (onAbort calls fail()), not auto-restart. Fix: onAbort → fail only while loading; otherwise let the throw reach handleFrame (code 'aborted').
2. minor cv-worker.js:77-80: isRuntimeDead misses this build's `abort(...)` string and `Insufficient memory`/OutOfMemoryError → errors on every frame forever. Fix regex `/\babort(ed)?\(|\bOOM\b|out of memory|Insufficient memory|OutOfMemoryError|Cannot enlarge memory/i`.
3. minor detector.js:328-335/:230-239: result from the previous session delivered after stop()+start() in the same tick (also app.js re-start on size change). Fix: session counter; drop mismatched results.
4. minor cv-worker.js:192-196 + detector.js:288-289: initMats failure on start leaves detector 'running' while frames get not-started. Fix: keep started=true (lazy re-init) or report back.
5. nit cv-worker.js:178-185: accept 16..4096 (pipeline minimum).
6. nit cv-pipeline.js:4 (Iris): header comment about load order is wrong; fix comment.
