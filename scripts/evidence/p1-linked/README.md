# Linked classroom preview timing

Baseline 786c507fc8cc4c25bbf331d64c5a8f31f677d99f. Candidate fb5f7683d312f67722841db3c26cc3a8290dac08. Test source bf952094b8b89f29b1832b237565741492bd1f67 based on the [earlier browser review](https://github.com/sir-eloyou/quiz-game/tree/4716595/scripts/evidence/p1-browser).

Each verified admission makes one linked preview and one class hero read. Other reads include Home activity. Preview supplies the verified link. The class hero RPC checks current ownership and revalidates the link internally. The candidate starts getUser concurrently with the preview after room_kind identifies a classroom. It consumes that check once for the matching account and preview object. It retains the same class-specific eligibility call and server join checks. No SQL changes, routing changes, cross-room caching, or changes to hero defaults and wallet data.

## Method

Export src, package.json, tsconfig.json, postcss.config.mjs and next.config.ts from each revision to separate temporary directories with installed dependencies. Use one build CPU, NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54989 and NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic. Build via next build --webpack. Run next start -H 127.0.0.1 -p 3513 for one build at a time. Use a new disposable PostgreSQL cluster per block with logical WAL, 64 MiB shared buffers and empty lobby_perf_fixture. In this evidence checkout set CAPACITY_DATABASE_URL=postgresql://synthetic@127.0.0.1:56593/lobby_perf_fixture and PAIR=1 or 2. Run node scripts/p1-browser.mjs. Save p1-browser.json as PAIR-BUILD.json where BUILD is 786c507 or candidate. Stop both services after each block. Order is main, candidate, candidate, main. Run python3 scripts/evidence/p1-linked/compare.py for medians.

Within each block, two solo contexts per path in manual, linked, linked, manual order followed by a four-context manual room and a four-context linked room. Fresh Chromium touch contexts at 390×844, 250 ms CDP latency, 4/1 Mbps, reduced motion, WebGL disabled. Loopback-only interception disables HTTP cache as in the previous review. Next, browsers and database share two CPU cores. Synthetic sessions, local auth adapter, empty ancillary reads, real fixture SQL. Automated typing excludes human entry time. No physical device or hosted throughput claim.

From loaded Home, time Join Game click through code entry, enabled form and submit to Connected and Ready plus two frames. Exclude only the four-context submit barrier. Resume click starts at the visible Continue playing link. Resume total starts before navigating back to Home. Both require a new own-seat state read at Home and again on return, one join only and correct final room count. Check span covers the start of the earlier preview or user check through completion of class hero read. Overlap measures concurrent browser requests. Values are milliseconds. Per-block shared cohorts are correlated, so results are descriptive.

## Decision

**Retain 786c507.** All 48 timed admissions and returns passed, plus four separate signed-in PIN fallback admissions and returns. Each block denied another student's preview and join, a locked hero and a revoked link, with zero resulting seats. No production writes or deployment.

|Path and contexts|Home to lobby main → candidate (s)|Continue click main → candidate (s)|Full return main → candidate (s)|
|---|---:|---:|---:|
|Linked solo|6.29 → 5.98|3.75 → 3.79|6.59 → 6.15|
|Linked four|13.31 → 11.03|6.89 → 9.46|12.35 → 17.95|
|Manual solo|5.49 → 5.06|4.05 → 4.04|6.72 → 6.61|
|Manual four|12.46 → 8.78|11.56 → 6.77|19.35 → 11.25|

[Raw medians and paired deltas](summary.txt). Four solo samples or eight group samples per path per build. Linked verification span fell from 911 to 618 ms solo and 1088 to 793 ms in groups. Solo linked Home to lobby improved by 133 and 636 ms across pairs. Group Home to lobby improved 7.94 s then regressed 1.91 s. Group linked Continue click regressed 1.20 and 4.11 s. The unchanged manual and resume paths varied considerably, so do not attribute the entire timing difference to the candidate. In particular, a four-context group on the same machine shares a CPU budget. No reliable end-to-end group benefit. Keep server checks intact and prioritize separate devices with normal caching before optimizing further.
