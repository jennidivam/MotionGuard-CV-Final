# Delegating to subagents in Claude Code

Reference notes for Juno (orchestrator). Everything here is **Sourced** from the official Claude Code docs unless labelled otherwise.

## 1. How the orchestrator should run

- `claude --agent orchestrator` makes the **main thread** take on the agent's system prompt, tool restrictions and model. *"A custom subagent's system prompt replaces the default Claude Code system prompt entirely"*. CLAUDE.md still loads. ([sub-agents](https://code.claude.com/docs/en/sub-agents#invoke-subagents-explicitly))
- A project default is possible with `"agent": "orchestrator"` in `.claude/settings.json`; the CLI flag overrides it. *(Design choice: MotionGuard does **not** set this default, so ordinary sessions keep normal Claude Code behaviour.)*
- `tools: Agent(opencv-expert, …)` is an **allowlist of spawnable subagent types**, but *"applies only to an agent running as the main thread with `claude --agent`"*. In a subagent definition the list inside the parentheses is ignored. ([sub-agents, Restrict which subagents can be spawned](https://code.claude.com/docs/en/sub-agents#restrict-which-subagents-can-be-spawned))
- If `Agent` is omitted from `tools`, the agent cannot spawn subagents. MotionGuard's specialists omit it, so all routing goes through Juno.

## 2. What a subagent knows when it starts

A non-fork subagent starts with a **fresh context**. It *"doesn't see your conversation history, the skills you've already invoked, or the files Claude has already read."* Its initial context is: its own system prompt + environment details, **the task message you write**, the CLAUDE.md hierarchy, a git-status snapshot, and the full text of skills in its `skills:` list. ([What loads at startup](https://code.claude.com/docs/en/sub-agents#what-loads-at-startup))

⇒ **Every TASK brief must be self-contained**: paste the upstream HANDOFF summaries, contract excerpts, file paths and acceptance checks. *(Design choice, follows from the above.)*

## 3. Things subagents cannot do

- **Ask the user.** `AskUserQuestion` is removed from every subagent (also `EnterPlanMode`, `ScheduleWakeup`, `Workflow`, among others). ([Available tools](https://code.claude.com/docs/en/sub-agents#available-tools)) Questions come back in the HANDOFF, and Juno asks the user.
- **Use most built-in tools in the background.** Background subagents keep `Read`, `Grep`, `Glob`, `Bash`, `Edit`, `Write`, `WebFetch`, `WebSearch`, `TodoWrite`, `Skill`, `SendMessage`, … but other built-ins are removed. (same section)
- **Nest without limit.** Subagents may spawn subagents up to three layers below the main conversation (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). ([Let subagents spawn their own](https://code.claude.com/docs/en/sub-agents#let-subagents-spawn-their-own-subagents)) Not used here: specialists have no `Agent` tool.

## 4. Foreground vs background

- **Foreground** subagents block until done; permission prompts pass through to the user. **Background** subagents run concurrently; their permission prompts surface in the main session naming the subagent. ([Run subagents in foreground or background](https://code.claude.com/docs/en/sub-agents#run-subagents-in-foreground-or-background))
- By default a custom subagent spawned from the main conversation starts in the background.
- *Design choice:* run independent specialists (e.g. webcam, pipeline, db in phase 2) in parallel. Run dependent steps (worker after pipeline) only after the upstream HANDOFF is reviewed.
- Default concurrency limit: at least 20 running subagents (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`). ([Concurrent subagent limit](https://code.claude.com/docs/en/sub-agents#concurrent-subagent-limit))

## 5. Continuing a specialist's work (resume)

- *"Each subagent invocation creates a new instance."* To continue one, resume it: Claude uses `SendMessage` with the agent's **ID or name** in `to`. Resumed subagents *"retain their full conversation history."* `SendMessage` does not require agent teams. ([Resume subagents](https://code.claude.com/docs/en/sub-agents#resume-subagents))
- A subagent that stops at its `maxTurns` limit returns output marked **partial** and can be resumed.
- A subagent *"treats messages from the agent that launched it as normal task direction"*, but *"a message from an agent doesn't count as your approval for a pending permission prompt."*
- *Design choice:* resume the **same** specialist for follow-up fixes on its own deliverable (keeps context). Start a **new** instance for a new task.

## 6. Model choice per task

`model` order: per-invocation parameter → agent's `model` field → `CLAUDE_CODE_SUBAGENT_MODEL` → parent's model. ([Choose a model](https://code.claude.com/docs/en/sub-agents#choose-a-model)) So Juno can escalate a failing `sonnet` specialist by passing `model: opus` on the next Agent call without editing the file.

## 7. Agent teams: not used (yet)

Agent teams are **experimental, disabled by default** (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`). Teammates share a task list and message each other directly, which *"add[s] coordination overhead and use[s] significantly more tokens"*, and fits poorly with *"sequential tasks, same-file edits, or work with many dependencies"*. ([agent-teams](https://code.claude.com/docs/en/agent-teams)) *Design choice:* MotionGuard uses subagents with hub-and-spoke routing instead, which keeps file ownership and contract approval in one place.

## Sources

- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/agent-teams
- https://code.claude.com/docs/en/settings
