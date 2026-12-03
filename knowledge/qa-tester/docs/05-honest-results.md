# 05 · Recording honest test results

Rule (CLAUDE.md #5, `source-labeling` skill): **never claim code was tested unless the test was run and its result observed.**

## What every result line contains

| Field | Example |
|---|---|
| Date | 2026-12-03 |
| Environment | Chromium 158.0.8127.36, Playwright 1.63.0, `python3 -m http.server` on 127.0.0.1 / live URL |
| Target | `public/` at commit `abc1234`, or live deploy id |
| Command | `BASE_URL=… node tests/no-network.test.js` |
| Input | fake camera (default pattern) / `still.y4m` / real webcam (model) |
| Observed output | the literal last line(s), e.g. `PASS no-network` or the FAIL list |
| Verdict | Pass / Fail / Blocked / Not run |

Write the result into `../test-results.md`, one row per run. Never edit an old row; add a new one.

## Wording

- **Tested <date> (<env>): <observed result>.** Use this only after you have seen the output.
- **Not run: <reason>.** For example: "no real webcam in the cloud session" or "Firefox not installed".
- **Blocked: <what>.** For example: "live URL not deployed yet". Say what would unblock it.
- **Partially tested:** say exactly which part ran.
- **Mutation-checked:** the test was also run against a deliberately broken copy, and it failed as expected. Quote that output too.

Never write "should pass", "works" or "verified" without the observed line. A fake camera is not a real camera, and localhost is not the live URL. Name the input and the environment.

## Failures

A failing test is a result, not something to hide. A bug report contains:
- the test;
- the observed output;
- the expected behaviour;
- the contract it breaks (skill and section);
- the owning file and agent (from the CLAUDE.md table).

The report goes into the HANDOFF for the orchestrator. Quinn does not fix other agents' files.

## Flaky tests

Re-run once. If the result differs, the verdict is **Flaky**: record both outputs and find the cause. A flaky test is usually a time-based wait. Fix it by waiting on a UI state or event instead.

## Sources
- Project: `CLAUDE.md` (non-negotiable constraint 5), `.claude/skills/source-labeling/SKILL.md`, `.claude/skills/handoff-protocol/SKILL.md`
- https://developer.chrome.com/docs/devtools/memory-problems (for soak evidence: record Task Manager / heap numbers, not impressions)
