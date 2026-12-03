# 01 · MotionGuard `netlify.toml`

**Purpose:** the complete Netlify config for MotionGuard. It contains:
- `[build] publish = "public"`, with no build command;
- security headers on every path, including a CSP with `'unsafe-eval'`, which opencv.js 4.13.0 requires (see [`../../docs/03-csp-opencv-finding.md`](../../docs/03-csp-opencv-finding.md));
- a long immutable cache for the versioned `/vendor/*` folder;
- `application/wasm` for any `.wasm` file;
- revalidation for `/js/*`.

**How to use:** copy `netlify.toml` to the repository root. Keep [`../02-headers-file/_headers`](../02-headers-file/_headers) identical; it is copied to `public/_headers`.

**How to check:**
```bash
python3 -c "import tomllib, json; print(json.dumps(tomllib.load(open('netlify.toml','rb')), indent=1))"
```
This checks TOML syntax and structure only. Netlify's own validation happens at deploy time.

**Test status:** Tested 2026-12-03 (Python 3.13 `tomllib`):
- Parses to `{"publish": "public"}` and 4 header rules: `/*`, `/vendor/*`, `/*.wasm`, `/js/*`.
- Its rules equal the `_headers` file (`PASS _headers == netlify.toml`, example 02).
- Its CSP value was verified in Chromium 158 (docs/03).
- Not run: an actual Netlify deploy. No deploy was approved, and the session has no Netlify account.
