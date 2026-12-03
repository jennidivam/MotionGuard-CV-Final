# REVIEW T-202b · wasm-worker-expert (Wren) reviews cv-pipeline.js (Iris) · approve-with-changes

Measured (real detector + worker, serve-local.py, Chromium 158): 2500-frame soak alternating diff/mog2 every 250 frames and toggling roi every 125 → liveMats 13 and heap 128 MB at every sample, 0 errors; stress phases (strobe, method flip every frame, 400 random dots, size change every 10 frames) → liveMats 13, 0 errors; 20 start/stop cycles → 13 running / 0 after stop. Independent constructor/delete count over 1500 frames: 2144 created, 2144 deleted after freeMats. Injected throws leave frameMats 0.

Findings (routed to Iris):
1. minor :92-102 resetBackground recreates MOG2 even in diff mode (churn under flicker). Fix: recreate only if the model was fed (mogFrames > 0).
2. minor :195 processFrame after freeMats re-allocates. **Orchestrator decision: keep auto-init (the worker relies on lazy re-init after a failed initMats); document it in the header and Contract A.**
3. minor :82-87 toError on non-Error objects → "[object Object]". Fix: use e.message || e.msg || String(e).
4. nit :249 guard `contours.delete()` with try/finally for frameMats.
5. nit :4-5 header comment about load order.
6. nit :230 per-frame MatVector: no change.
7. nit frameMats extra field: recorded in Contract A.
