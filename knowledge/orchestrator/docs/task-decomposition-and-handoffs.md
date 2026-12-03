# Task decomposition and handoffs for the MotionGuard team

Practice notes for Juno. Facts about Claude Code are **Sourced** (links below). The process itself is a **Design choice** documented in `CLAUDE.md` and `docs/expert-roster.md`.

## 1. A good task

| Field | Rule |
|---|---|
| Owner | Exactly one agent, the owner of every file the task edits (`docs/expert-roster.md` §5.3) |
| Goal | One sentence, observable outcome |
| Context | Everything the agent needs, pasted. Subagents start with an empty context ([sub-agents](https://code.claude.com/docs/en/sub-agents#what-loads-at-startup)) |
| Deliverable | Files and/or a document |
| Acceptance checks | Testable bullets, ideally copied from the docs' checklists |
| Dependencies | Task ids that must be **done** first |

Split when a task touches files with two owners, or when it has a design step and a build step that different agents own (UX copy → UI build).

## 2. Dependency order (from `docs/expert-roster.md` §6)

```
contracts (Juno) ─► UX flows + copy (Axel) ─────────────┐
                 ─► webcam.js (Camila) ─────────────────┤
                 ─► cv-pipeline.js (Iris) ─► cv-worker/detector (Wren) ─┤
                 ─► db.js (Ines) ───────────────────────┤
                                                        ▼
                                  UI integration (Uma) ─► QA (Quinn) ─► deploy + docs (Nora) ─► audit (Milo)
```

Parallel: everything in the second column. Serial: pipeline → worker, all → UI → QA → deploy.

## 3. Reviewing a HANDOFF (checklist)

- [ ] `Files changed` ⊆ files the agent owns.
- [ ] No privacy-guardrails violation (network calls, CDN, camera before Start).
- [ ] `Contract impact` is a *proposal*. Decide it, log it in `decision-log.md`, ask `meta-agent` to update skills, re-brief affected agents.
- [ ] `Evidence` is either an observed result or "Not run". Never accept "should work" as a test result.
- [ ] Every `Request` becomes a TASK for the right owner. Every `Question for the user` is asked by Juno (subagents can't use `AskUserQuestion`).

## 4. Routing bugs from QA

Bug → owner of the file where the fix belongs (not the file where the symptom shows). Example: boxes drawn at the wrong place. If `result.boxes` are wrong → Iris; if scaling on the overlay is wrong → Uma.

## 5. Escalation

- Same task fails twice → re-run with `model: opus` passed on the Agent call (per-invocation model beats the agent file's `model`, [Choose a model](https://code.claude.com/docs/en/sub-agents#choose-a-model)), or pair with a reviewer agent.
- A specialist that stopped at `maxTurns` returns partial output. **Resume** it with `SendMessage` rather than restarting ([Resume subagents](https://code.claude.com/docs/en/sub-agents#resume-subagents)).

## 6. Outward-facing actions

Production deploy, `git push`, deleting user data: only after explicit user approval in this conversation. A message from another agent is not approval (Sourced: *"A message from an agent doesn't count as your approval for a pending permission prompt"*).

## Sources

- https://code.claude.com/docs/en/sub-agents
- Project: `CLAUDE.md`, `docs/expert-roster.md`, `.claude/skills/handoff-protocol/SKILL.md`
