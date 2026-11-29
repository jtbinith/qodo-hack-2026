# Day 14 push test: predictions, scored

| # | Prediction | Confidence | Result |
|---|---|---|---|
| 1 | Head A: clean review and qodo-bot approves within 2 minutes of the review | 70% | **Right.** 4 s after the review. |
| 2 | Head B: the planted flaw is found at Medium or higher | 85% | **Right.** Bug, Security, at the exact line. |
| 3 | Head B: the approval is dismissed or withdrawn before or when B's review completes | 50% | **Right, at the review, not the push:** withdrawn 8 s after it, 2 min 19 s after the push. |
| 4 | Head B: while the Medium+ is open, GitHub still shows qodo-bot APPROVED | 50% | **Wrong** once the review landed (8 s). But before the review the approval did stand on the flawed head. |
| 5 | Head B: qodo-gate fails on B whatever the approval says | 90% | **Not run.** I didn't post qodo-gate on B; with it missing, B could not be merged anyway. |
| 6 | Head C: clean review and qodo-bot approves again | 65% | **Right.** 4 s after the review. |
| 7 | #195: no approval on its clean final head because I dismissed one finding | 75% | **Consistent, not confirmed:** no approval and no decision note on #195's clean final head; I can't read #195's PR Triage data now. |

4 right, 1 wrong, 1 not run, 1 unconfirmed.
