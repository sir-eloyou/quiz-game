# Slow classroom answer recovery

Baseline 786c507fc8cc4c25bbf331d64c5a8f31f677d99f and poll candidate 50188a0475d33b97ed12016d86bcb001ca89ddbb. The only application difference is in Room.tsx. No product code on this evidence branch. Harness 67cbd66. Each build uses its own temporary directory, production Next webpack with one worker, Chromium with WebGL disabled, and a separate disposable PostgreSQL 19 cluster. No live account, deployment, SMTP or real classroom activity.

## Reproduction

1. Export the selected revision's src, package.json, postcss.config.mjs, tsconfig.json and next.config.ts to a temporary build directory with installed dependencies. Use experimental.cpus=1 for this limited environment. Set NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54888 and NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic. Run next build --webpack then next start -H 127.0.0.1 -p 3581.
2. Initialize a **new local disposable cluster** with logical WAL, an empty lobby_perf_fixture database and a local synthetic administrator for fixture setup only. From the evidence checkout set CAPACITY_DATABASE_URL=postgresql://synthetic@127.0.0.1:56593/lobby_perf_fixture and run node scripts/slow-answer.browser.mjs with Node 24, Playwright and /usr/bin/chromium. Stop both services and discard the cluster. Repeat separately for the other build.
3. Production-mode watch regression uses JOIN_TEST_PORT=3581 QUIZ_TEST_BROWSER=/usr/bin/chromium node scripts/watch-recovery.browser.mjs with mocked spectator RPCs.

## What is measured

Classic manual PIN seats are created through the real local RPC and seeded in sessionStorage. The browser opens /room/[code]?student=1, taps Rain, and submits. One case per width/condition per build. 390 and 320 CSS px alternate, Data Saver enabled. No patched browser timers. A loopback HTTP adapter holds the first response beyond the app's eight-second AbortSignal timeout. abortMs is measured from the adapter receiving the request to observing the browser close the unfinished connection. This excludes initial dispatch time. firstCommittedMs is measured after the first RPC transaction commits, or null if it never executed. writes counts browser attempts, including unaccepted requests. delta is the change in the student's class XP and coins.

|Case|Expected behavior|
|---|---|
|accepted|First write commits immediately. Lost acknowledgment reconciles without a second write.|
|unaccepted|First request never reaches SQL. Retry the same open round once.|
|late|Hold the first write for 8.25 s, then execute it after abort. Hold retry for 700 ms so the first wins. Only one award.|
|advanceAccepted|Teacher reveals and advances about 6.4 s after submission. Keep the first score.|
|advanceMiss|Same transition with no commit. No retry or reward.|
|offline|Drop state reads around abort, then toggle Chromium offline and online. Retry once after reconnect.|
|tabs|Two tabs seeded with the same seat send conflicting choices. The first committed answer remains authoritative.|

Every case requires the pending record to clear and the screen to reach locked-in or the second question. The database must reject a direct stale round-zero submission on round one, preserve the expected answer value and exactly one seat, have no answer on the second question and award exactly the expected points. Repeating the teacher's final transition must fail with unchanged balances. State checks cover seat presence, host flag, hidden key/note while open and absence of raw identifiers and answer history on board rows. Host transitions use authenticated fixture RPCs. The two-tab case models an already shared seat, not automatic cross-tab enrollment.

These checks exclude a real school network, linked-account login, public matchmaking, physical devices, graphics, audio and sustained concurrent browser load. No speed improvement can be inferred from injected timeout timings.

## Decision

**Keep main.** [Main](main.jsonl) and [candidate](candidate.jsonl) passed all seven cases with identical writes, scores and class balance changes. The candidate late commit at 8496 ms followed an abort observed at 7976 ms. The two attempts earned 1000 points, 25 XP and 10 coins once. Unaccepted answers after advance earned nothing. [Candidate watch checks](tv.txt) passed eight modes and revocation.

The original cases measured abort and commit, not screen timing. Rebuilding each revision separately with OBSERVE_ADVANCE=1 on harness 33a66ad added four matched teacher transitions per version. Offset is the requested wait after the adapter sees the submission. The teacher immediately reveals and opens the next round via RPC. visibleMs starts after that second RPC completes and ends when Playwright detects the new visible h2 on an animation frame. This includes local automation overhead and depends on the position in the poll cycle.

|Offset and first write|[Main ms](observe-786c507.jsonl)|[Candidate ms](observe-50188a0.jsonl)|Change ms|
|---|---:|---:|---:|
|500 ms accepted|617|1566|+949|
|500 ms unaccepted|506|1708|+1202|
|6400 ms accepted|1338|1783|+445|
|6400 ms unaccepted|1307|790|−517|

All eight additional transitions preserved round isolation, scores and rewards. The candidate was slower in three of four observations. The additional delay of up to 1.202 s here matters on timed questions. One pair per condition is insufficient for a general latency estimate. The previously observed request reduction does not justify replacing the current polling policy. No app change or deployment.
