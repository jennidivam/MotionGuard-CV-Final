# Orchestrator knowledge (Juno)

Read this folder before planning or delegating, and prefer these notes over memory.

## Reference notes (`docs/`)

| File | Covers |
|---|---|
| [docs/delegating-to-subagents.md](docs/delegating-to-subagents.md) | `--agent`, `Agent(type)` allowlists, empty starting context, what subagents can't do, foreground/background, resume with `SendMessage`, model escalation, why not agent teams |
| [docs/task-decomposition-and-handoffs.md](docs/task-decomposition-and-handoffs.md) | Task fields, dependency order, HANDOFF review checklist, bug routing, escalation, outward-facing actions |

## Examples (`examples/`)

| File | Shows | Test status |
|---|---|---|
| [examples/01-task-brief-and-handoff.md](examples/01-task-brief-and-handoff.md) | Filled TASK → HANDOFF pair for `db.js` and Juno's follow-up | Not run (document) |
| [examples/02-mvp-task-board.md](examples/02-mvp-task-board.md) | MVP broken into 13 owned tasks with critical path | Not run (document) |

## Working files

- [`task-board.md`](task-board.md): current tasks (id, owner, deliverable, acceptance checks, status)
- [`decision-log.md`](decision-log.md): approved decisions and contract changes
- Course rubric: add the professor's guide here as `rubric.md` when available

## Project links

- [`../../docs/README.md`](../../docs/README.md), [`../../docs/expert-roster.md`](../../docs/expert-roster.md), [`../../CLAUDE.md`](../../CLAUDE.md)
