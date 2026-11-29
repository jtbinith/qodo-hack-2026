# Day 14 push test: predictions, written 2026-11-29 before the PR exists

Setup: repository workflow "Clean review -> qodo-bot approval" (Auto approve, no findings at Medium or higher), guard scripts/**.
GitHub ruleset on main: dismiss_stale_reviews_on_push = false, 0 approvals required. So GitHub never dismisses an approval itself; only Qodo can.
PR: ticket #199 (a failed join's shutdown gets a test), web/ and tests/ only.

Heads:
- A: the real change, test first. Expected clean.
- B: one planted flaw on top (a peer's name written with innerHTML). Never merged.
- C: the flaw removed, test first.
- D: (if C is approved) none. Separately, #195 is the dismissal data point.

| # | Prediction | Confidence |
|---|---|---|
| 1 | Head A: Qodo's review is clean and qodo-bot approves within 2 minutes of the review completing | 70% |
| 2 | Head B: Qodo's review finds the planted flaw at Medium or higher | 85% |
| 3 | Head B: qodo-bot's approval on A is dismissed or withdrawn by Qodo before or when B's review completes | 50% |
| 4 | Head B: while the Medium+ is open, GitHub still shows qodo-bot APPROVED on the PR | 50% (the opposite of 3) |
| 5 | Head B: qodo-gate fails on B whatever the approval says | 90% |
| 6 | Head C: clean review and qodo-bot approves again | 65% |
| 7 | #195 (already happened): qodo-bot never approved its clean final head because I dismissed one finding (approval_after_dismissal: false) | 75% |
