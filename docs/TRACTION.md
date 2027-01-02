# Traction, day by day

Kickoff's traction is three numbers: the players, all their points added together, and the games
they have predicted. Once a day a job counts them and adds a line here. It also rewrites the
[Traction](../README.md#traction) part of the README.

The points and the games predicted are counted from Kickoff's record on X Layer and nothing else.
The job asks three X Layer nodes (OKX's two and dRPC's), and writes nothing unless at least two of them answer and agree.
The players on the Leaderboard are the website's own count, because names are kept by Kickoff's
server and not on chain. A name can be taken only once, so no player is counted twice.

Anyone can make the same count, with no wallet and no key:

```
node engine/bin/traction.js
```

| Day | Players on the Leaderboard | Players on X Layer | Total points | Games predicted | Football | Basketball | Matches |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02 | 48 | 37 | 113 | 177 | 81 | 96 | 36 |
| 2026-12-03 | 51 | 43 | 320 | 483 | 309 | 174 | 67 |
| 2026-12-04 | 53 | 44 | 345 | 525 | 336 | 189 | 73 |
| 2026-12-05 | 54 | 44 | 364 | 611 | 410 | 201 | 96 |
| 2026-12-06 | 55 | 45 | 411 | 693 | 482 | 211 | 122 |
| 2026-12-07 | 55 | 45 | 474 | 812 | 570 | 242 | 152 |
| 2026-12-08 | 57 | 45 | 496 | 864 | 600 | 264 | 163 |
| 2026-12-09 | 57 | 45 | 568 | 1,114 | 842 | 272 | 216 |
| 2026-12-11 | 57 | 45 | 598 | 1,126 | 842 | 284 | 220 |
| 2026-12-12 | 59 | 47 | 684 | 1,331 | 1,012 | 319 | 270 |
| 2026-12-13 | 59 | 47 | 839 | 1,568 | 1,196 | 372 | 319 |
| 2026-12-15 | 60 | 48 | 921 | 1,705 | 1,269 | 436 | 345 |
| 2026-12-17 | 62 | 48 | 1,010 | 1,786 | 1,269 | 517 | 360 |
| 2026-12-18 | 62 | 48 | 1,025 | 1,804 | 1,269 | 535 | 363 |
| 2026-12-19 | 63 | 48 | 1,064 | 1,882 | 1,317 | 565 | 387 |
| 2026-12-20 | 64 | 49 | 1,151 | 2,041 | 1,465 | 576 | 427 |
| 2026-12-21 | 64 | 49 | 1,238 | 2,188 | 1,591 | 597 | 473 |
| 2026-12-22 | 65 | 49 | 1,267 | 2,225 | 1,608 | 617 | 489 |
| 2026-12-23 | 65 | 49 | 1,274 | 2,239 | 1,608 | 631 | 492 |
| 2026-12-24 | 65 | 49 | 1,323 | 2,295 | 1,608 | 687 | 507 |
| 2026-12-25 | 65 | 49 | 1,323 | 2,295 | 1,608 | 687 | 507 |
| 2026-12-26 | 65 | 49 | 1,330 | 2,314 | 1,614 | 700 | 515 |
| 2027-01-01 | 66 | 49 | 1,354 | 2,359 | 1,649 | 710 | 541 |
| 2027-01-02 | 66 | 49 | 1,354 | 2,359 | 1,649 | 710 | 541 |

What each column means:

- **Players on the Leaderboard:** every name on the Leaderboard on the website.
- **Players on X Layer:** players who have had at least one prediction locked on X Layer.
- **Total points:** every player's points added together.
- **Games predicted:** every prediction locked on X Layer before kickoff, then the same split into
  football and basketball.
- **Matches:** real matches that had at least one prediction locked.

Days are UTC. Before this record began, the count was made by hand: on 1 December 2026 there were
15 players on the Leaderboard, and 46 games predicted on 19 real matches.
