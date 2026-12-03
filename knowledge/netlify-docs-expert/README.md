# Deployment & documentation knowledge (Nora)

**Read this folder before answering.** Prefer these notes over memory. Each note labels its claims as Sourced, Design choice or Verify, and ends with its sources.

> **Verified 2026-12-03 (Chromium 158):** the site CSP must be `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`. opencv.js 4.13.0 fails without `'unsafe-eval'`, and a looser CSP on the worker script alone does not help. See [docs/03](docs/03-csp-opencv-finding.md).

## Project references
- [`../../docs/05-netlify-deployment.md`](../../docs/05-netlify-deployment.md): netlify.toml, headers, MIME, caching, checklist (its CSP "Verify" item is resolved by docs/03 here)
- Netlify custom headers: https://docs.netlify.com/manage/routing/headers/
- Netlify caching overview: https://docs.netlify.com/build/caching/caching-overview/
- Netlify create deploys: https://docs.netlify.com/deploy/create-deploys/
- Record here: `runbook.md` (deploy steps used), `live-checks.md` (observed headers on the live URL)

## docs/
| Note | Covers |
|---|---|
| [`01-deploy-methods.md`](docs/01-deploy-methods.md) | Git, CLI (`--prod`, `--allow-anonymous`), drag and drop, API; publish dir; approval rule |
| [`02-netlify-toml-and-headers.md`](docs/02-netlify-toml-and-headers.md) | `[build]`, `[[headers]]`, `_headers` syntax, wildcards, ignored headers, global scope, keeping both files equal |
| [`03-csp-opencv-finding.md`](docs/03-csp-opencv-finding.md) | MDN on `'unsafe-eval'` / `'wasm-unsafe-eval'`, the tested strict / eval / split cases, risk and mitigation |
| [`04-caching-mime-https.md`](docs/04-caching-mime-https.md) | Default cache headers, atomic-deploy invalidation, immutable vendor folder, `application/wasm`, nosniff, HTTPS, secure context |
| [`05-readme-practices.md`](docs/05-readme-practices.md) | What a README contains (GitHub Docs), the MotionGuard README outline, writing rules |

## examples/ (each has a README with a Test status line)
| Example | What it is |
|---|---|
| [`01-netlify-toml`](examples/01-netlify-toml/) | The complete `netlify.toml` (validated with `tomllib`) |
| [`02-headers-file`](examples/02-headers-file/) | The equivalent `public/_headers`, plus `compare_with_toml.py`, which fails on drift |
| [`03-verify-headers`](examples/03-verify-headers/) | `verify_headers.py`: post-deploy header check (pass and fail cases tested locally) |

Not yet run: any real Netlify deploy, and the verify script against a live URL.
