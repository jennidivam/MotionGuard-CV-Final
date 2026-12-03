# Decision log

| Date | Decision | Why | Affects |
|---|---|---|---|
| 2026-12-03 | Worker protocol v1 and IndexedDB schema v1 frozen as in `docs/expert-roster.md` §5 | Lets specialists build in parallel | wasm-worker-expert, opencv-expert, indexeddb-expert, webcam-media-expert, ui-designer, qa-tester |
| 2026-12-03 | All handoffs go through the orchestrator; specialists have no Agent tool | One place that holds context and approves contract changes | all |
| 2026-12-03 | Prebuilt single-file opencv.js 4.13.0, self-hosted under `public/vendor/opencv-4.13.0/` | No `.wasm` MIME risk, no CDN | wasm-worker-expert, netlify-docs-expert |
