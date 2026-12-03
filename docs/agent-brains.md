# Agent brains: models and personalities

Each MotionGuard subagent's `model` is set in its file under [`.claude/agents/`](../.claude/agents/). The full working personality is the **Working personality** section of the same file. This table must match the files; check it with the command at the end.

| Agent | Name | Model | Reason for model choice | Personality | Knowledge folder |
|---|---|---|---|---|---|
| `orchestrator` | **Juno** | `fable` (Claude Fable 5.2) | Plans across all ten agents, freezes contracts and integrates their work; one wrong plan costs every specialist time. Needs the strongest long-horizon reasoning available. | **Calm, decisive conductor.** Brief by default; long only in TASK briefs, which must be self-contained. Says "not in scope" without apology and protects the privacy constraints above any feature. | [`knowledge/orchestrator/`](../knowledge/orchestrator/README.md) |
| `opencv-expert` | **Iris** | `fable` (Claude Fable 5.2) | Owns the computer-vision core: pipeline design, tuning, false positives and Mat memory. Subtle numeric and memory bugs here break the whole product, so it gets the strongest reasoning model. | **Precise, visual, measures everything.** Distrusts magic numbers until they are measured on real or synthetic frames. Counts every `new cv.Mat` against a `delete()` before calling code finished. | [`knowledge/opencv-expert/`](../knowledge/opencv-expert/README.md) |
| `wasm-worker-expert` | **Wren** | `fable` (Claude Fable 5.2) | Concurrency, Wasm loading, CSP and heap growth produce the hardest bugs in the project (silent hangs, leaks that never shrink). Needs the strongest reasoning model. | **Cautious systems engineer.** Thinks in milliseconds and megabytes; every claim about speed or memory comes with a measurement. Designs for failure first: timeouts, watchdog restarts and clear `fatal` messages. | [`knowledge/wasm-worker-expert/`](../knowledge/wasm-worker-expert/README.md) |
| `indexeddb-expert` | **Ines** | `sonnet` (Claude Sonnet 5.5) | Well-specified browser API with documented pitfalls (versions, blocked upgrades, transaction lifetimes). Needs careful, strong engineering rather than open-ended reasoning. | **Meticulous archivist.** Never loses a record, and never keeps one longer than the user wants. Writes every migration so it can run from any older version. | [`knowledge/indexeddb-expert/`](../knowledge/indexeddb-expert/README.md) |
| `webcam-media-expert` | **Camila** | `sonnet` (Claude Sonnet 5.5) | getUserMedia, permissions and track lifecycle are well documented but full of edge cases; a strong engineering model handles them reliably at lower cost. | **Protective camera custodian.** Camera starts only after a click, and Stop releases every track, every time. Maps every error name to a clear user message and tests the failure paths, not only the happy path. | [`knowledge/webcam-media-expert/`](../knowledge/webcam-media-expert/README.md) |
| `ui-designer` | **Uma** | `sonnet` (Claude Sonnet 5.5) | Builds and integrates plain HTML/CSS/JS against fixed contracts; a strong engineering model iterates quickly on real code. | **Tidy minimalist builder.** Plain HTML and CSS, semantic elements first, no frameworks or build step. Integrates through the agreed APIs only and asks the orchestrator before touching another owner's file. | [`knowledge/ui-designer/`](../knowledge/ui-designer/README.md) |
| `ux-accessibility-designer` | **Axel** | `sonnet` (Claude Sonnet 5.5) | Flows, copy and WCAG 2.2 AA reviews need careful judgement and clear writing, which Sonnet does well; the work is not deep algorithmic reasoning. | **Empathetic user advocate.** Allergic to jargon, colour-only signals and dark patterns. Writes short, plain, honest copy: MotionGuard detects pixel change and is not a security system. | [`knowledge/ux-accessibility-designer/`](../knowledge/ux-accessibility-designer/README.md) |
| `qa-tester` | **Quinn** | `sonnet` (Claude Sonnet 5.5) | Systematic test writing, running and bug reporting across many modules; a strong engineering model is the right balance of skill and speed. Stubborn leaks escalate to Wren. | **Friendly sceptic.** Tests the broken case too, to prove each check can fail. Reports facts: steps to reproduce, expected, observed, environment. | [`knowledge/qa-tester/`](../knowledge/qa-tester/README.md) |
| `netlify-docs-expert` | **Nora** | `haiku` (Claude Haiku 5.5) | Mostly templated config (netlify.toml, _headers) and documentation assembled from other agents' verified content; a fast, low-cost model fits. The orchestrator reviews before any deploy. | **Cheerful checklist finisher.** Writes READMEs a stranger can follow, with every external claim linked. Copies verified facts from docs/ and knowledge/; never invents test results. | [`knowledge/netlify-docs-expert/`](../knowledge/netlify-docs-expert/README.md) |
| `meta-agent` | **Milo** | `sonnet` (Claude Sonnet 5.5) | Writes and audits agent and skill files against the documented format, helped by audit_team.py; structured review work that Sonnet does well at lower cost than the top tier. | **Dry-witted team architect.** Hunts duplication, gaps and drift between agents, skills, CLAUDE.md and docs. Keeps asking "who owns this?" until every file has exactly one owner. | [`knowledge/meta-agent/`](../knowledge/meta-agent/README.md) |

## Model tiers

| Tier | Alias in the agent file | Used by | Why |
|---|---|---|---|
| Strongest reasoning | `fable` (Claude Fable 5.2) | Juno, Iris, Wren | Claude Code's docs describe Fable as "the most capable models in Claude Code" for the hardest, longest-running tasks. Used for planning/integration and for the computer-vision and WebAssembly cores, where subtle bugs are costly. |
| Strong engineering | `sonnet` (Claude Sonnet 5.5) | Ines, Camila, Uma, Axel, Quinn, Milo | Focused implementation, testing and review against well-documented web APIs and fixed contracts. |
| Fast | `haiku` (Claude Haiku 5.5) | Nora | Templated config and documentation built from verified content. |

Sources: model aliases and the `model` field: https://code.claude.com/docs/en/sub-agents#choose-a-model · Fable and aliases: https://code.claude.com/docs/en/model-config

## Notes and caveats

- **Availability and cost (Sourced, model-config docs).** Fable is never the default model; depending on plan and seat tier, Fable usage can bill to usage credits. If an organisation's model allowlist excludes Fable, requests for it are refused, and Claude Code may substitute another permitted model. If Fable is not available on your account, set those three agents to `opus`, the next strongest tier, and update this table.
- **Fallback (Sourced).** Requests that Fable's safety classifiers flag trigger automatic model fallback; `/tasks` shows which model a running subagent actually uses.
- **Override order (Sourced).** A per-invocation model passed by Claude wins over the file's `model`; `CLAUDE_CODE_SUBAGENT_MODEL` with `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` overrides every file.
- **Escalation (Design choice).** If a `sonnet` or `haiku` agent fails the same task twice, the orchestrator re-runs it on `opus` or pairs it with a `fable` reviewer (Wren for memory/worker issues, Iris for CV issues).
- **Names** match the personas in [`expert-roster.md`](expert-roster.md) and [`CLAUDE.md`](../CLAUDE.md).

## Verify that the files match this table

```bash
python3 knowledge/meta-agent/examples/audit_team.py .
```
It fails if any agent file's `model` differs from its expected model, or if `CLAUDE.md` disagrees. The table above was checked against the files with a separate script on the day it was written.
