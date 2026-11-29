# Day 14 push test: does Qodo take back its approval when the code under it changes?

PR [#201](https://github.com/jtbinith/qodo-hack-2026/pull/201) (ticket #199, `web/` and `tests/` only). Workflow "Clean review -> qodo-bot approval" (Auto approve, no findings at Medium or higher), guard `scripts/**`.
GitHub's ruleset on `main` has `dismiss_stale_reviews_on_push: false` and 0 required approvals, so only Qodo can take an approval back. `main` requires `npm test` and `qodo-gate` on the head.
Predictions hashed in `00-predictions-hash.md` (commit `f1b313d`, 14:34Z) before the PR existed. `01-predictions.md` matches (`5126a5fe…`).

Push times are when GitHub started CI for that head (the push itself is a few seconds earlier).

| Head | What | Pushed (CI start) | Qodo review | Approval on GitHub |
|---|---|---|---|---|
| A `48e9854` | the real change, test first | 14:38:41Z | 14:40:18Z, 0 findings | **APPROVED** 14:40:22Z |
| B `586ec9d` | **planted flaw**: peers' names written into the map key with `innerHTML` (labelled in its commit message) | 15:06:45Z | 15:08:56Z, 1 bug: ["Room peers can run code on map viewers"](https://github.com/jtbinith/qodo-hack-2026/pull/201#discussion_r4731920996) (Security) | still APPROVED until **15:09:04Z**: dismissed by Qodo, "Qodo merge automation withdrew its approval." |
| C `e9aaf0d` | flaw removed, test first | 15:12:12Z | 15:12:56Z, 0 findings | **APPROVED** again 15:13:00Z |

**Result:** for 2 min 19 s after the flawed push, the PR still showed Qodo's approval while an XSS sat on its head. Qodo withdrew it 8 s after its own review of the new head finished, not on the push. What covered the window was my required `qodo-gate` on the head, which I only post after a clean review of that commit.

Also seen: Qodo's "PR approved by Qodo" note for head A (14:40:23Z) is gone from the PR; only a new note for head C (15:13:01Z) is there. GitHub's timeline still keeps the first approval and its dismissal (`data/timeline-201.json`).

Files: `data/timeline-201.json` (commits, reviews, the dismissal), `data/head-*-poll.log` (my 15 s polls of the PR's reviews), `02-predictions-scored.md`.

## Same commit, two verdicts (#203)
I closed #201 unmerged and opened [#203](https://github.com/jtbinith/qodo-hack-2026/pull/203) with only head A's two commits, so `main` gets no planted commit. Its head was the exact commit Qodo had approved with 0 findings on #201 (`48e9854`, 14:40Z).

Qodo's review of #203 at 15:28:26Z, same commit: **2 action-required findings** (`data/pr203-findings.json`):
- "A throwing shutdown escapes the join listener without being logged": **real**, missed on #201. Fixed test first (`6c712ad`) and marked implemented.
- "Failed join is shut down before the page's failure handler runs": **wrong**. It cites "Compliance 5033042 … `failed()` runs before shutdown", a criterion Qodo generated; ticket #199 says the opposite ("`watchJoin` shutting the attempt down itself before `failed`"). Dismissed as a false positive at 15:38Z with the owner's go.

After the dismissal, no qodo-bot approval in 8 minutes and no new Qodo review of `6c712ad`; `qodo-gate` success, posted by me. So prediction 7 (a dismissal stops the auto-approval) stays **consistent, not confirmed**: there was also no fresh review for Qodo to approve on.

## Correction (29 Nov, ~16:20Z): Qodo was right, I was wrong to dismiss
I judged the second #203 finding against an older copy of ticket #199. The ticket changed between Qodo's two reviews of `48e9854`:
- 14:40:18Z: Qodo's clean review on #201.
- 14:46:24Z: I added two Decisions to #199 (answering my factory's questions), including "`failed()` runs first, so the lobby and the toast always come back, then the shutdown. If the shutdown throws, catch it and log it."
- 15:28:26Z: Qodo's review on #203 of the same commit, with the updated ticket: both findings follow those new lines (the order and the logged error).

So the "two verdicts" came from the ticket changing, and both findings were right. My dismissal of e2bf9563 was wrong. The code now follows the ticket: [#205](https://github.com/jtbinith/qodo-hack-2026/pull/205), `failed()` first, then the shutdown, test first.
