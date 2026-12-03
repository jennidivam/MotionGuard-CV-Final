# OpenCV.js 4.13.0 (vendored, self-hosted)

| | |
|---|---|
| File | `opencv.js` (single file, WebAssembly embedded as base64; no separate `.wasm`) |
| Version | OpenCV 4.13.0 (official prebuilt OpenCV.js) |
| Official release | https://github.com/opencv/opencv/releases/tag/4.13.0 |
| Downloaded from | https://github.com/opencv/opencv/releases/download/4.13.0/opencv-4.13.0-docs.zip → `js/bin/opencv.js` (path as recorded in `knowledge/wasm-worker-expert/docs/01-loading-opencv-js.md`) |
| Size | 10,964,323 bytes |
| SHA-256 | `63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0` |
| Vendored | 2026-12-03, unmodified (byte-identical to the downloaded file) |

Verify:

```bash
sha256sum public/vendor/opencv-4.13.0/opencv.js
# 63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0
```

## License

OpenCV 4.5.0 and later is released under the **Apache License 2.0**
(https://opencv.org/license/ · https://github.com/opencv/opencv/blob/4.13.0/LICENSE).
The file is redistributed here unmodified. Third-party components bundled in the build
carry their own notices: https://github.com/opencv/opencv/tree/4.13.0/3rdparty

## Notes

- Never load OpenCV.js from a CDN at runtime; MotionGuard serves this file from its own origin.
- The folder name carries the version, so it can be cached as immutable
  (`/vendor/*` → `Cache-Control: public, max-age=31536000, immutable`). A new OpenCV version goes
  into a new folder.
- This build needs `'unsafe-eval'` in the CSP `script-src` (Embind uses `new Function`); see
  `knowledge/wasm-worker-expert/docs/05-webassembly-security-and-csp.md`.
- Loaded only by `public/js/cv-worker.js` via `importScripts('../vendor/opencv-4.13.0/opencv.js')`.
