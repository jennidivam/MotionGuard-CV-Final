# 02 · `public/_headers` (same rules as netlify.toml)

**Purpose:** a drag-and-drop deploy uploads only `public/`, so the root `netlify.toml` is not part of it. This file carries the same header rules into the publish directory. `compare_with_toml.py` parses both files and fails if they differ, so the two cannot drift silently.

**Files**
- `_headers`: copy it to `public/_headers`.
- `compare_with_toml.py`: run it with Python 3.11+ (stdlib `tomllib`). Its default arguments are `./_headers` and `../01-netlify-toml/netlify.toml`.

**How to run**
```bash
python3 compare_with_toml.py
python3 compare_with_toml.py ../../../../public/_headers ../../../../netlify.toml   # once the real files exist
```

**Test status:** Tested 2026-12-03 (Python 3.13):
- On these files: `build.publish = 'public', rules: 4` / `PASS _headers == netlify.toml`, exit 0.
- Mutation check against a copy with `X-Frame-Options: SAMEORIGIN`: `MISMATCH /*` with both values printed, then `FAIL`, exit 1.
- The parser was also used to turn `_headers` into rules for the local test server in example 03; that server then served exactly these headers.
- Not run: how Netlify itself combines duplicate rules when both files are deployed. Verify on the first deploy (docs/02).
