# MotionGuard: Team Instructions

**Project:** MotionGuard, a privacy-first, browser-based webcam motion detector with a local activity log.
**Course:** CAI 2840 Computer Vision, final exam project.
**Stack:** plain HTML/CSS/JS (no build step), OpenCV.js 4.13.0 (WebAssembly) in a Web Worker, IndexedDB, static hosting on Netlify.

## Non-negotiable constraints

1. **Browser-only and static.** No backend, serverless function, API, API key, database server, CDN script, web font or analytics.
2. **Webcam frames and event data never leave the device.** CSP `connect-src 'self'` enforces this.
3. **Camera only after the user clicks Start Camera.** Stop releases every track. A visible indicator shows while the camera is on.
4. **Delete every `cv.Mat`, `cv.MatVector` and `matVector.get(i)` result.**
5. **Label claims** as Sourced (with link), Design choice or Verify. **Never claim code was tested unless the test was run and its result observed.**
6. **Honest scope:** MotionGuard detects pixel change. It is not face recognition and not a security system.

The full rules are in the `privacy-guardrails` skill. The research behind every decision is in [`docs/`](docs/README.md).

## Repository map

```
CLAUDE.md                  this file
docs/                      research (01–07), expert-roster.md, later report.md
.claude/agents/            10 project subagents (00-orchestrator … 09-meta-agent)
.claude/skills/<name>/     12 shared skills (SKILL.md each)
knowledge/<agent-name>/    per-agent knowledge: README index, docs/ (sourced notes), examples/ (tested)
public/                    the deployed site (created during the build phase)
tests/                     QA tests
netlify.toml               static deploy config (publish = "public")
```

## Knowledge first (every agent, every task)

Each agent owns `knowledge/<agent-name>/` (folder name = the subagent `name`):

```
knowledge/<agent-name>/README.md    index: what each note covers, test status of each example
knowledge/<agent-name>/docs/        reference notes from official documentation, with source links
knowledge/<agent-name>/examples/    2–3 small, correct, runnable examples with a "Test status" line
```

**Before answering, every agent reads its README, then the relevant `docs/` notes and `examples/`, and prefers them over its own memory.** If a note disagrees with memory, the note wins (cite it). If a note is missing, wrong or outdated, the agent says so in its HANDOFF; the orchestrator assigns the fix. `knowledge/shared/README.md` holds links every agent uses. The OpenCV.js examples need the official `opencv.js` downloaded locally (it is git-ignored); see `knowledge/opencv-expert/README.md`.

Verified facts that override older text anywhere (2026-12-03, Chromium 158):
- opencv.js 4.13.0 needs CSP `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'` (Embind uses `new Function`).
- `cv` is a self-resolving thenable: wait with `Module.onRuntimeInitialized` or `cv.then(() => resolve())`; **never `await cv`** (hangs). `cv.HEAPU8.length` gives the Wasm heap size.

## The team

Models, the reason for each choice and full personalities: [`docs/agent-brains.md`](docs/agent-brains.md).

| Subagent (`name`) | Persona | Model | Role | Owns |
|---|---|---|---|---|
| `orchestrator` | **Juno** | fable | Plans, delegates, enforces contracts, integrates | `knowledge/orchestrator/` |
| `opencv-expert` | **Iris** | fable | Motion-detection pipeline in OpenCV.js 4.13.0 | `public/js/cv-pipeline.js` |
| `wasm-worker-expert` | **Wren** | fable | Wasm loading, worker protocol, memory, watchdog | `public/js/cv-worker.js`, `public/js/detector.js`, `public/vendor/opencv-4.13.0/` |
| `indexeddb-expert` | **Ines** | sonnet | Local event library | `public/js/db.js` |
| `webcam-media-expert` | **Camila** | sonnet | Camera permission, stream lifecycle, frame grab, snapshots | `public/js/webcam.js` |
| `ui-designer` | **Uma** | sonnet | HTML/CSS/JS interface and integration | `public/index.html`, `public/css/app.css`, `public/js/app.js`, `public/js/ui-*.js` |
| `ux-accessibility-designer` | **Axel** | sonnet | Flows, all UI copy, WCAG 2.2 AA | `knowledge/ux-accessibility-designer/` |
| `qa-tester` | **Quinn** | sonnet | Test plans, test runs, release verdict | `tests/`, `knowledge/qa-tester/` |
| `netlify-docs-expert` | **Nora** | haiku | Netlify config/deploy, README, report | `netlify.toml`, `scripts/serve-local.py`, `README.md` |
| `meta-agent` | **Milo** | sonnet | Creates and audits agents and skills | `.claude/agents/`, `.claude/skills/` |

The four required agents are the orchestrator, OpenCV.js expert, WebAssembly/Web Worker expert and IndexedDB expert. The rest support them. There are deliberately **no** backend, database-server, cloud or ML-training agents (see `docs/expert-roster.md` §8).

### Shared skills (`.claude/skills/`, preloaded through each agent's `skills:` field)

| Skill | Purpose | Preloaded into |
|---|---|---|
| `privacy-guardrails` | Hard privacy and scope rules | all |
| `source-labeling` | Sourced / Design choice / Verify; honest test reporting | all |
| `handoff-protocol` | TASK brief and HANDOFF report formats | all |
| `static-vanilla-js` | No-build conventions, file layout, module vs classic worker | orchestrator, opencv, wasm-worker, indexeddb, webcam, ui, netlify-docs |
| `opencv-mat-hygiene` | Mat allocation/deletion rules | opencv, wasm-worker, qa |
| `worker-protocol` | Main↔worker message contract | orchestrator, opencv, wasm-worker, webcam, ui, qa |
| `media-lifecycle` | Camera start/stop/errors/frame grab | webcam, ui, ux-a11y, qa |
| `idb-contract` | IndexedDB schema, API and rules | orchestrator, indexeddb, ui, qa |
| `status-and-errors-a11y` | Live regions, indicator, keyboard, contrast | webcam, ui, ux-a11y, qa |
| `devtools-debugging` | Chrome DevTools procedures | opencv, wasm-worker, indexeddb, webcam, qa |
| `static-deploy-headers` | netlify.toml, headers, caching, checklist | wasm-worker, qa, netlify-docs |
| `agent-spec-authoring` | How to write and audit agents and skills | orchestrator, meta-agent |

All skills set `user-invocable: false`: they are background knowledge for the agents, not slash commands.

## The orchestrator's responsibilities

The orchestrator (Juno) is the **only** agent that delegates. It:

1. **Turns a request into tasks** on `knowledge/orchestrator/task-board.md`: id, owner, deliverable, acceptance checks, dependencies.
2. **Sequences work** by dependency (`docs/expert-roster.md` §6): contracts → UX flows and copy → webcam, pipeline and db in parallel → worker → UI integration → QA → deploy → docs → meta audit.
3. **Writes TASK briefs** that contain everything the specialist needs. Subagents start with an empty context and see nothing of earlier conversations except `CLAUDE.md`.
4. **Owns the contracts.** The worker protocol (§5.1 of the roster) and the IndexedDB event record (§5.2) are frozen. Changes are proposed in a HANDOFF, decided by the orchestrator, recorded in `knowledge/orchestrator/decision-log.md`, propagated to skills by the meta-agent, and re-briefed to every affected agent.
5. **Reviews every HANDOFF**: owned files only, no privacy violation, real evidence or "Not run".
6. **Routes requests, bugs and questions.** Specialists' requests become new TASKs for the owning agent. QA bugs go back to the file owner. Questions for the user are asked by the orchestrator, because subagents cannot ask the user.
7. **Escalates**: a `sonnet`/`haiku` task that fails twice is re-run on `opus` or paired with a `fable` reviewer (Wren or Iris).
8. **Guards outward-facing actions**: production deploys, pushes and data deletion only with the user's explicit approval.
9. **Declares done** only when the checklists in `docs/02`, `docs/05` §7 and `docs/07` §5 pass on the live URL, the memory soak plateaus, and there are zero network requests after load.

## How work flows (hub and spoke)

```
                 ┌──────────────────── user ────────────────────┐
                 ▼                                               ▲
          ┌─────────────┐  TASK brief   ┌──────────────────┐    │ report, questions
          │ orchestrator│ ────────────► │ specialist agent │    │
          │   (Juno)    │ ◄──────────── │  (Iris, Wren, …) │    │
          └─────────────┘   HANDOFF     └──────────────────┘    │
                 │  next TASK (with the HANDOFF context pasted in)│
                 ▼                                               │
          next specialist … → qa-tester → netlify-docs-expert ───┘
```

- **Specialists never delegate or message each other.** Their `tools` lists omit `Agent`, so they cannot spawn subagents. Everything returns to the orchestrator.
- Every specialist reply ends with a **HANDOFF** block (`handoff-protocol` skill): status, files changed, contract impact, evidence, open Verify items, requests for other roles, questions for the user.
- The orchestrator reads the HANDOFF, updates the task board, and writes the next TASK for whoever is next, **pasting in** the parts of earlier HANDOFFs that agent needs.
- **One owner per file.** If an agent needs a change in someone else's file, it puts the request in its HANDOFF and the orchestrator assigns it to the owner.

### Example: "add a MOG2 option"

1. orchestrator → `opencv-expert`: implement `method: 'mog2'` in `cv-pipeline.js`. HANDOFF proposes the settings key `method`.
2. orchestrator approves (decision log) → `meta-agent` updates the `worker-protocol` and `idb-contract` skills.
3. orchestrator → `ux-accessibility-designer`: copy for the toggle. → `ui-designer`: add the control and persist it via `db.setSetting`.
4. orchestrator → `qa-tester`: pipeline + memory soak with MOG2. Bugs route back to the owners.
5. orchestrator → `netlify-docs-expert`: update README/report. Reports to the user.

## Running the team in Claude Code

- **Recommended:** start the session as the orchestrator, so its `Agent(...)` allowlist applies and the main thread follows its loop:
  ```bash
  claude --agent orchestrator
  ```
- From a normal session you can also delegate explicitly: *"Use the orchestrator subagent to plan the IndexedDB work"* or `@"indexeddb-expert (agent)" review db.js`. When you call a specialist directly, you play the orchestrator's role. Pass the HANDOFF on yourself.
- `/agents` lists the team. Agent and skill files are picked up automatically when edited.
- Check the definitions: `claude plugin validate .claude/agents`.

## Conventions

- Local run: `python3 scripts/serve-local.py 8080`, then open `http://localhost:8080`. It applies the `netlify.toml` headers, so the real CSP is tested; localhost is a secure context, so the camera works. Never use `file://`.
- Commit messages: imperative mood, say which agent/task produced the change (e.g. `T-012 indexeddb-expert: add v2 migration`).
- Project-wide research goes into `docs/`; agent-specific reference notes and examples go into `knowledge/<agent-name>/`. Always with a source link, and examples only marked Passed after they were run.
