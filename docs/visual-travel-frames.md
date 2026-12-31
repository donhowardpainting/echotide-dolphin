# Visual Upgrade & Full-World Travel — frame times

Measured on this box with a software renderer (SwiftShader). Absolute milliseconds are not meaningful for a phone or a desktop GPU. Compare only the same view and the same quality, new build against the build before this branch (origin/main 8cf9bca).

One comparable phone round, 3 timed frames per view:

| Screen | View | Before (main) | After |
| --- | --- | ---: | ---: |
| phone 390x844, Auto | reef | 5032 | 5423 |
| phone 390x844, Auto | chesapeake | 2369 | 2643 |
| phone 390x844, Auto | above the reef | 3078 | 3324 |
| phone 390x844, High | reef | 4705 | 5415 |
| phone 390x844, High | chesapeake | 2262 | 2658 |
| phone 390x844, High | above the reef | 2693 | 3427 |

Open ocean is new, so there is no before number. On the new build it was 815 ms (Auto) and 888 ms (High) in this round.

On this software renderer the new phone views are roughly 8–12% slower on Auto and about 15–27% slower on High. A phone on Auto, and a phone at any quality, starts with the plain light and only takes the richer light after it has held its pace; if that costs pace, the richer light is taken back.

The longer desktop timing run was stopped before a matching before/after desktop pair finished. Desktop High on the new build, from the earlier longer run (10 frames), was 15292 ms reef, 6590 ms Chesapeake, 9312 ms above the reef, 2390 ms open ocean. Those desktop numbers have no before pair.

Model: Claude Opus 5.6 Medium
