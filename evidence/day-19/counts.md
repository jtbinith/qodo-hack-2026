# Day 19 counts (GitHub data, not Qodo Analytics), captured 2026-11-29

- PRs: 95 (80 merged, 15 closed). `prs.json`
- Qodo findings, parsed from each PR's "Code Review by Qodo" comment (status tag per finding, no tag = open): 444 on 81 PRs. `findings.json` (+3 on #126, read separately)
- Merged PRs: 381 findings. Resolved 335 (88%), Dismissed 25, Open 19, Outdated 2. Median 3 per merged PR, 15 with none.
- qodo-gate: 70 commit statuses on 38 PRs, 11 red on 4 PRs. `qodo-gate-statuses.json`
  - 6 "Qodo's review ... is not complete" (#112 x2, #116 x4), 22-23 Nov.
  - 4 "High or Medium open" (#116 x2, #130 x2). 1 drill PR (#106).
  - Red then green: #130 only.
  - After 2026-11-23T11:00Z: 54 statuses on 33 PRs, 4 red, none "not complete".
- Merges since qodo-gate became required (2026-11-22T15:23Z) without a green gate on the head: 9 of 43 (owner bypass): #107 #113 #116 #117 #120 #123 #126 #131 #191.
- Replay of #116 d264fe6: `replay.txt`.

Scripts: `d19q.py` (PR detail), `d19s.py` (statuses), `d19f.py` (finding parse). They read and write under /tmp.
