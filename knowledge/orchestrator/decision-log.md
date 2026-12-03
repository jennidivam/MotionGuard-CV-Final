# Decision log

| Date | Decision | Why | Affects |
|---|---|---|---|
| 2026-12-03 | Worker protocol v1 and IndexedDB schema v1 frozen as in `docs/expert-roster.md` §5 | Lets specialists build in parallel | wasm-worker-expert, opencv-expert, indexeddb-expert, webcam-media-expert, ui-designer, qa-tester |
| 2026-12-03 | All handoffs go through the orchestrator; specialists have no Agent tool | One place that holds context and approves contract changes | all |
| 2026-12-03 | Prebuilt single-file opencv.js 4.13.0, self-hosted under `public/vendor/opencv-4.13.0/` | No `.wasm` MIME risk, no CDN | wasm-worker-expert, netlify-docs-expert |
| 2026-12-03 | CSP `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'` | Verified: opencv.js 4.13.0 throws EvalError without `'unsafe-eval'`; a worker-only policy is not applied in Chromium. No inline scripts or other origins limit the risk | netlify-docs-expert, wasm-worker-expert, qa-tester |
| 2026-12-03 | Wait for OpenCV.js with `onRuntimeInitialized` / `cv.then(() => resolve())`, never `await cv` | Verified: `cv` is a self-resolving thenable; `await cv` hangs, the tutorial's `instanceof Promise` check skips the wait | wasm-worker-expert, opencv-expert, qa-tester |
| 2026-12-03 | Add `X-Frame-Options: DENY` next to CSP `frame-ancestors 'none'`; headers only in netlify.toml; local testing via `scripts/serve-local.py` | Older-browser fallback; matches the deploy skill and verify_headers.py; one source of truth | netlify-docs-expert, qa-tester |
