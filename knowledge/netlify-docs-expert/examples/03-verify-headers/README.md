# 03 · Verify the deployed headers

**Purpose:** a post-deploy check that the live site sends MotionGuard's required headers. It makes three plain GET requests (no data sent) and checks:
- HTTPS, or localhost;
- exactly one CSP header, with:
  - `connect-src 'self'` only;
  - `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`;
  - `default-src` / `worker-src 'self'`;
  - `object-src`, `base-uri`, `frame-ancestors 'none'`;
- `Permissions-Policy camera=(self), microphone=()`;
- `nosniff`, `no-referrer`, `X-Frame-Options DENY`;
- `opencv.js`: a long-lived immutable Cache-Control with nothing contradicting it, and a JavaScript MIME type;
- `/js/app.js`: revalidated on every load.

It does **not** check `/*.wasm` (MotionGuard's default build ships no separate `.wasm` file), and it does not open a browser. Use the qa-tester examples for browser behaviour.

**How to run** (Python 3.8+, stdlib only)
```bash
python3 verify_headers.py https://<site>.netlify.app
python3 verify_headers.py http://127.0.0.1:8080 --vendor /vendor/opencv-4.13.0/opencv.js --js /js/app.js
```
Exit 0 means all checks pass. Paste the output into `../../live-checks.md` with the date and deploy id.

**Test status:** Tested 2026-12-03 (Python 3.13) against a local stub site:
- **Setup:**
  - The stub site has `index.html`, `vendor/opencv-4.13.0/opencv.js` and `js/app.js`.
  - It was served by the project test server, which adds headers by path prefix.
  - Its rules were generated from `../02-headers-file/_headers`, using that example's parser.
- **A. Test server as-is** (it appends `Cache-Control: no-store` to every response): `17/18 checks passed`, exit 1. The only FAIL was `opencv.js: Cache-Control … [got: public,max-age=31536000,immutable,no-store]`; the script caught the contradicting header.
- **B. Same rules, server without the extra no-store:** `18/18 checks passed`, exit 0.
- **C. Broken rules** (an extra `connect-src` host, no `'unsafe-eval'`, no Permissions-Policy): `15/18 checks passed`, exit 1, with exactly those 3 FAILs.
- **D. Nothing listening:** `ERROR … Connection refused` lines, exit 1, no traceback.
- **Not run:** against a real Netlify URL (nothing deployed yet).
