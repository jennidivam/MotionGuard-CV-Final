---
name: handoff-protocol
description: "The TASK brief and HANDOFF report formats MotionGuard agents use to pass work through the orchestrator. Use whenever an agent starts a delegated task or reports back."
user-invocable: false
---

# Handoff protocol (SK-12)

Source: `CLAUDE.md` ("How work flows"), `docs/expert-roster.md` §6.

**All work flows through the orchestrator.** Specialists never delegate to each other and never assume another agent saw their output. The orchestrator reads every HANDOFF, decides the next step, and writes the next TASK, pasting in whatever context the next agent needs (subagents start with an empty context).

## TASK brief (orchestrator → specialist)

```
TASK <id> · Owner: <agent-name>
Goal: <one sentence>
Context: <upstream HANDOFF summaries, decisions, contract versions>
Inputs to read: <docs/…, knowledge/…, files>
Files you may edit: <paths you own>
Deliverable: <files / document>
Acceptance checks: <testable bullets>
Constraints: privacy-guardrails; file ownership; <task-specific>
Return: a HANDOFF block
```

## HANDOFF report (specialist → orchestrator), always the last thing in your reply

```
## HANDOFF
From: <agent-name> · Task: <id>
Status: done | partial | blocked
Summary: <2–4 lines of what you did>
Files changed: <path: what changed> (only files you own)
Contract impact: none | PROPOSED change to <worker-protocol | idb-contract | copy.js> (exact diff)
Evidence: <what you ran and the observed result, or "Not run">
Open Verify items: <list or none>
Requests: <role> should <action>, because <reason> (orchestrator decides)
Questions for the user: <list or none>
Risks: <list or none>
```

## Rules

- Change only files listed under "Files you may edit". Describe needed edits to other files under **Requests**.
- A contract change is only a **proposal** until the orchestrator approves it and re-briefs every affected agent.
- If blocked, stop and report `Status: blocked` with the reason. Don't work around a constraint.
- Questions for the user go in the HANDOFF; the orchestrator asks the user (subagents cannot).
