---
name: agent-spec-authoring
description: "How to write and audit MotionGuard subagent files (.claude/agents) and skills (.claude/skills) per the official Claude Code docs, and how to check the team for overlap, gaps and drift. Use when creating, changing or reviewing the agent team."
user-invocable: false
---

# Agent and skill spec authoring (SK-11)

Sources: [Claude Code subagents](https://code.claude.com/docs/en/sub-agents), [Claude Code skills](https://code.claude.com/docs/en/skills), `docs/expert-roster.md`.

## Subagent file rules (Sourced)

- Location `.claude/agents/*.md` (scanned recursively; filename doesn't matter, identity is `name`).
- YAML frontmatter must start on line 1. Required: `name` (no `:`, not starting with `-`), `description` (when to delegate). Unknown fields are silently ignored, so spell exactly: `tools`, `disallowedTools`, `model`, `skills`, `color`, `maxTurns`, `memory`, `effort`, `permissionMode`, `isolation`, `background`, `omitClaudeMd`.
- The Markdown body is the subagent's whole system prompt. It does not get the Claude Code system prompt or conversation history; it does get CLAUDE.md, git status and preloaded `skills`.
- `skills:` preloads full skill content at startup. Skills with `disable-model-invocation: true` cannot be preloaded.
- `tools` is an allowlist. Omitting `Agent` stops a subagent from spawning others. `Agent(a, b)` restricts spawn targets **only** when the agent runs as the main thread (`claude --agent <name>`).
- Subagents cannot use `AskUserQuestion`. Questions for the user go back through the orchestrator.
- `model`: `opus`, `sonnet`, `haiku`, a full model ID, or `inherit`.
- Combined descriptions over ~15,000 tokens trigger a warning. Keep descriptions short.

## Skill file rules (Sourced)

- `.claude/skills/<name>/SKILL.md`; directory name = command name unless `name` is set.
- `description` drives automatic use (put the key use first; listing truncates at 1,536 chars).
- `user-invocable: false` = background knowledge (hidden from `/` menu, Claude can still load it).
- Keep `SKILL.md` under 500 lines; move detail to supporting files.

## MotionGuard conventions (Design choice)

- Every agent preloads `privacy-guardrails`, `source-labeling` and `handoff-protocol`.
- Specialists have no `Agent` tool: all handoffs go through the orchestrator.
- One owner per file (`docs/expert-roster.md` §5.3). The prompt names the files the agent may edit.
- Each agent reads `knowledge/shared/README.md` and its own `knowledge/<folder>/README.md` first.

## Audit checklist

- [ ] Every roster agent has a file; `name`, `model`, `skills` match the roster.
- [ ] Every skill exists, parses, and is used by ≥ 2 agents (or the exception is justified).
- [ ] Every `public/` file has exactly one owner; no two agents claim it.
- [ ] No agent, skill or task implies a backend, API, key, upload, CDN or analytics.
- [ ] Skills and prompts agree with the current `docs/` (no stale APIs, versions or headers).
- [ ] Validate: `claude plugin validate .claude/agents` and a YAML parse of every frontmatter.
