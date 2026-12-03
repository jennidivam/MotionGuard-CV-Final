# QA knowledge (Quinn)

**Read this folder before answering.** Prefer these notes and the project docs over memory. Each note labels its claims as Sourced, Design choice or Verify, and ends with its sources.

## Project references
- [`../../docs/06-troubleshooting.md`](../../docs/06-troubleshooting.md): diagnosis procedures
- Checklists: [`02`](../../docs/02-webcam-capture.md) §6, [`05`](../../docs/05-netlify-deployment.md) §7, [`07`](../../docs/07-privacy-responsible-design.md) §5
- [`test-results.md`](test-results.md): append-only log of **observed** results
- Deliverable (to be created by Quinn): `test-plan.md`

## docs/
| Note | Covers |
|---|---|
| [`01-test-strategy.md`](docs/01-test-strategy.md) | Risk-ordered test layers, principles, release gate |
| [`02-playwright-fake-media.md`](docs/02-playwright-fake-media.md) | Chromium fake-camera switches, `grantPermissions`, track-state assertions |
| [`03-network-worker-idb-testing.md`](docs/03-network-worker-idb-testing.md) | Request capture incl. workers, two-phase no-network rule, worker and IndexedDB assertions |
| [`04-devtools-memory-idb.md`](docs/04-devtools-memory-idb.md) | Task Manager, Performance memory, heap snapshot comparison, soak procedure, Application → IndexedDB |
| [`05-honest-results.md`](docs/05-honest-results.md) | Result-line format, Tested / Not run / Blocked wording, bug reports, flaky tests |

## examples/ (each has a README with a Test status line)
| Example | What it checks |
|---|---|
| [`01-camera-smoke`](examples/01-camera-smoke/) | No `getUserMedia` before Start; one live video track; Stop ends every track |
| [`02-no-network-privacy`](examples/02-no-network-privacy/) | No off-origin, non-GET or fetch/xhr/beacon request, and none after load (page + workers) |
| [`03-indexeddb-assert`](examples/03-indexeddb-assert/) | Schema v1, event + snapshot atomic, JPEG Blob, persistence, delete-all |

All three were run on 2026-12-03 (Chromium 158.0.8127.36, Playwright 1.63.0). Each was also run against a deliberately broken copy, and it failed as expected.
