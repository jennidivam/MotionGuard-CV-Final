# Team audit procedure

Reference notes for Milo. **Design choice**, built on the Sourced rules in the other notes. Run after any change to `.claude/`, `CLAUDE.md` or `docs/expert-roster.md`, and before a release.

## Steps

1. **Mechanical checks:** run `claude plugin validate .claude/agents`, then `python3 -I knowledge/meta-agent/examples/audit_team.py .`. Any ERROR blocks.
2. **Roster consistency:** names, models, owned files and preloaded skills match `docs/expert-roster.md` and the `CLAUDE.md` team table (the script checks names and models; check ownership by reading).
3. **Delegation boundary:** only `orchestrator` lists `Agent`; its `Agent(...)` allowlist names exactly the 9 specialists (script checks).
4. **Skill coverage:** every skill preloaded by ≥ 1 agent; every contract an agent touches is preloaded (e.g. anyone editing `cv-worker.js` has `worker-protocol` + `opencv-mat-hygiene`). Read each agent's owned files against its `skills:`.
5. **Overlap and gaps:** each file in `public/` has exactly one owner; no two agents claim the same deliverable; every task type on the task board has an owner. No backend, cloud or ML-training agents (roster §8).
6. **Drift:** frozen contracts in skills (`worker-protocol`, `idb-contract`) match `knowledge/orchestrator/decision-log.md`. A decided change not reflected in a skill is a finding.
7. **Size:** SKILL.md < 500 lines; descriptions put the use case first (truncation at 1,536 chars).
8. **Record:** append a row to `../audit-log.md`: date, what was checked, findings (errors/warnings with file names), changes made. Proposed changes to agents go to the orchestrator in a HANDOFF; Milo edits `.claude/` only when tasked.

## Sources

- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/skills
