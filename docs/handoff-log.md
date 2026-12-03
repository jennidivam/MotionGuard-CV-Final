# Handoff log: building MotionGuard

How the MotionGuard app was built by the agent team in [`CLAUDE.md`](../CLAUDE.md), coordinated by the orchestrator (Juno). Every task went orchestrator → specialist (TASK brief) → orchestrator (HANDOFF) → next specialist. Specialists never handed work to each other directly. Models and personalities: [`agent-brains.md`](agent-brains.md). Contracts used by every agent: [`knowledge/orchestrator/build-brief.md`](../knowledge/orchestrator/build-brief.md). Task status: [`knowledge/orchestrator/task-board.md`](../knowledge/orchestrator/task-board.md).

## Wave 0: planning (orchestrator)
- **T-100 · Juno (orchestrator):** wrote the build brief with five interface contracts (A pipeline, B worker protocol v1.1, C IndexedDB API, D webcam/demo API, E copy) and the file-ownership table, so six specialists could work in parallel without touching each other's files. Decision: headers live only in `netlify.toml`; OpenCV waits via `onRuntimeInitialized` (never `await cv`); CSP includes `'unsafe-eval'` (verified requirement of opencv.js 4.13.0).

## Wave 1: modules in parallel
| Task | Agent | Model | Delivered | Evidence (from HANDOFF) | Handed to |
|---|---|---|---|---|---|
| T-101 | ux-accessibility-designer (Axel) | sonnet | `public/js/copy.js` (COPY: 18 top-level groups, `cameraError`, `storageError`, `fmt`), `knowledge/ux-accessibility-designer/flows.md` (states, status vs alert, focus rules) | Node import check: 18 keys, all 10 camera codes and 6 storage codes have messages, fallbacks work. No browser test. Verify: 3 doc URLs from memory, Firefox/Safari re-enable steps | Uma (keys, flows §2/4/5, `aria-disabled` Start), Quinn (no inline strings) |
| T-106 | netlify-docs-expert (Nora) | haiku | `netlify.toml` (publish=public, no build, 7 header rules incl. CSP with 'unsafe-eval', application/wasm, immutable /vendor), `scripts/serve-local.py` (applies netlify.toml headers locally) | tomllib parse OK; curl -sI showed CSP, Permissions-Policy, nosniff, application/wasm, vendor immutable; verify_headers 15/18 (missing index.html/app.js not yet built, X-Frame-Options) | Juno added X-Frame-Options (decision log); Quinn uses serve-local.py |
