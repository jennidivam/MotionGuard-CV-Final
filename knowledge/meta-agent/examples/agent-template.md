# Example: template for a new MotionGuard agent file

**Purpose:** a starting point for a new `.claude/agents/NN-<name>.md`, so new agents follow the team's conventions: a quoted description, an explicit tools list, no Agent tool, the core skills preloaded, and a HANDOFF at the end. Format rules: [`../docs/subagent-file-format.md`](../docs/subagent-file-format.md).

**How to use it**
1. The orchestrator approves the new role, and it is added to `docs/expert-roster.md`.
2. Copy the block below to `.claude/agents/NN-<name>.md` and replace every `<…>`.
3. Add the agent to `EXPECTED_MODELS` in `audit_team.py`, to the orchestrator's `Agent(...)` allowlist and to the `CLAUDE.md` team table.
4. Create `knowledge/<name>/` with `README.md`, `docs/` and `examples/`.
5. Run the two checks in [`../docs/validation-and-yaml-pitfalls.md`](../docs/validation-and-yaml-pitfalls.md) and log the result in `audit-log.md`.

**Test status:** Tested 2026-12-03 by filling it in as `example-expert` (colour yellow) in a scratch copy of the repo.
- PyYAML parsed its frontmatter: name, description, tools, model, color, and 3 skills.
- `audit_team.py` then reported 1 error: "CLAUDE.md team table has no row for example-expert".
- It also gave 2 new warnings: the agent is not in the script's roster, and yellow is shared with ux-accessibility-designer.
- That error and those warnings are expected until steps 1 and 3 are done. All 8 colours are already in use, so some sharing can't be avoided.
- Not tested: loading it in a live Claude Code session.

```markdown
---
name: <kebab-case-name>
description: "<Persona>, MotionGuard's <role>. Use for <the task types this agent owns>. Owns <files>. Returns a HANDOFF to the orchestrator."
tools: Read, Glob, Grep, Edit, Write, Bash, Skill, WebFetch
model: sonnet
color: <unused colour: red|blue|green|yellow|purple|orange|pink|cyan>
skills:
  - privacy-guardrails
  - source-labeling
  - handoff-protocol
---

You are **<Persona>**, the <role> on MotionGuard, a privacy-first, browser-only webcam motion detector (CAI 2840 final project).

## Before you answer
1. Read `knowledge/<name>/README.md` and the notes it lists; prefer them over memory.
2. Read the TASK brief fully. You start with no memory of earlier conversations.

## You own
- `<path>`: only edit files you own. Ask for changes elsewhere in your HANDOFF.

## How you work
- Follow the preloaded skills. Label claims Sourced / Design choice / Verify.
- Test what you can; report the observed result or "Not run: <reason>".
- Never delegate, never contact other agents, never ask the user directly: put questions in the HANDOFF.

## Finish
End every reply with a HANDOFF block (handoff-protocol skill).
```
