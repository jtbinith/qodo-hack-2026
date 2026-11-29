# Blind coding-agent diagnosis (fresh Claude Code sub-agent, 2026-11-29)

Brief given: job URL 45728195052/job/139603296120, attempt 1, commit 9d8ffae, the verified log excerpt (failed-log-excerpt.txt), a copy of the repo at 9d8ffae with no git history, and the note that Qodo gave no CI feedback (`/checks` retired; CLI read returned CI_REVISION_MISMATCH). Not allowed: PR #147's description or comments, any other Actions run, main or later commits. Read-only `gh` allowed to look for where missing files come from. Asked for one cause, fact vs inference, fix/rerun/no change, what the red job hid, a diff only if justified.

## Its report (verbatim, lightly trimmed)

I've settled on an ordering problem: PR 147 was tested before the two PRs that add the missing skill files had merged into main. It needs no code change.

1) What failed
- Test: "both skills the work-ticket skill names exist", at tests/work-ticket-skills.test.mjs:13.
- Assertion: `assert.ok(existsSync(file('.claude/skills/flake-or-regression/SKILL.md')))` at line 14 was false.
- 1 of 301 tests; the other 300 passed.
- Reproduced: `cd <copy> && node --test tests/work-ticket-skills.test.mjs` gives the same failure (7 pass, 1 fail).

2) Cause and evidence
- `ls -la .claude/skills` shows only qodo-codebase-wisdom, qodo-review, qodo-review-resolver and work-ticket.
- The failed commit only touches .claude/skills/work-ticket/SKILL.md; committed 00:21:44Z, job failed 00:22:21Z.
- #145 (group-device-check, base main) adds .claude/skills/group-device-check/SKILL.md, merged 00:57:08Z.
- #146 (flake-or-regression, base main) adds .claude/skills/flake-or-regression/SKILL.md, merged 00:57:43Z.
- #147 base main, changes only work-ticket/SKILL.md and the test; merged 01:02:44Z.
- tests.yml (at that commit) runs on pull_request into main: checkout, npm ci, test:unit, test:browsers. So the job tested #147 merged with main as it stood at 00:22, when main had neither skill.

3) Fact vs inference
- Facts: the failing assertion, the two missing directories, which files #145/#146 add, the timestamps, the trigger.
- Inference: that GitHub's test merge also lacked both files (follows from merge times; merge commit not read); that group-device-check was missing too (its assertion never ran: the first assert.ok stops the test). Did not confirm a later run passed.

4) Next step
No code fix. A plain re-run of this run won't pass: it re-tests the same pinned test merge from 00:22. A new run after 00:57:43Z (new push, update from main, reopen) should pass this test. Unverified.
"The real gap is process: the PR's test depended on #145 and #146 merging first. That ordering should have been stated in the PR, or the PR stacked on those branches."

5) What the red job hid
- The browser-test step (direct and relay, with its re-run for the known flaky step) was skipped: no evidence either way for this commit.
- The group-device-check existence check (line 15) never ran.
- The other 7 tests in the file passed.

6) Proposed change: none.

## My check of the agent against the real evidence
- Right: test, line, assertion, 300/301, skipped browser step, both PRs and their merge times (match `git log --first-parent main`: 17fca29 #145 00:57:06 +0000, 465ea1f #146 00:57:42), no code change.
- Right, and I confirmed what it couldn't: the next run after both merged (45732471210, b2e7a0a) passed 335/335 unit tests and the browser tests with no flaky re-run; `git range-diff` shows the 4 commits are identical, only the base moved.
- Miss (because of the blind rule): "the ordering should have been stated in the PR". It was, in the first line of the PR description, which it wasn't allowed to read.
- Unverified claim: that a plain re-run would re-test the same pinned merge and fail again. Not tested (re-running would add a run to the history; not done).
