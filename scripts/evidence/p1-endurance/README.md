# 200-seat Classic endurance review

Baseline [786c507](https://github.com/sir-eloyou/quiz-game/commit/786c507fc8cc4c25bbf331d64c5a8f31f677d99f), harness [32ce632](../../classroom-capacity.test.mjs). Review tests only. No app, routing, schema or production changes.

## Reproduction and limits

Use Linux cgroup v2, Node with pg and Playwright installed, a **new disposable PostgreSQL cluster** with logical WAL, 64 MiB shared buffers and an empty capacity_fixture database. Use only the local port of that cluster. Stop and discard the cluster after the test. Run from the repository root.

    CAPACITY_DATABASE_URL=postgresql://synthetic@127.0.0.1:56593/capacity_fixture \
    CAPACITY_WEAK=1 CAPACITY_ENDURANCE=1 node scripts/classroom-capacity.test.mjs

The fixture applies repository migrations and the listed review SQL locally. The HTTP adapter uses synthetic auth roles and a 24-connection pool. The database runs in shared memory alongside the adapter and clients under a shared two-core quota. The test measures classroom RPC behavior. It excludes browser rendering, live Supabase authentication and transport, device radio conditions, real school Wi-Fi and public games.

One Classic game, 200 manual PIN entrants, one concurrent answer and one state request per seat per round, followed by a conflicting answer from every seat. Every tenth initial answer loses its response after commit. The client waits 500 ms then retries the same answer. Simulated round-trip delay of 150–400 ms applies to admission, PIN reconnect, initial answer and poll bursts, and staggered reveal polls. Host operations, retries, conflicting duplicates and immediate post-reconnect state reads use plain loopback. Measurements include queue time. The burst p95 pools answer and state durations and includes recovery time on dropped replies. Subsequent reveal polling sends 200 requests staggered over up to four seconds and waits for each wave to finish. This is a controlled burst and reveal workload, with no claim of constant polling throughout every stage.

Elapsed gameplay starts after lobby admission, access probes and teacher start. Ten real intervals of at least 60 seconds, no fixture clock jumps. Auto Next receives eight competing host requests per transition after the minimum reveal gate. The fixture deliberately holds reveal open while it polls. In rounds 1, 5 and 9 all 200 rejoin by PIN and must get their original seat token and board identity. Only aggregate measurements are saved.

The harness checks wrong rounds, every stored answer after conflicting retries, scores at reveal and finish, unique board IDs, XP issuance and unchanged class XP/coin balances after repeated finalization. It checks tokens in both directions across two classes sharing a synthetic student ID, an unrelated teacher, a student attempting host advancement, hidden keys during open, and missing private identifiers and other students' raw answers on reveal boards. Public rewards, linked-account economics and database policies outside this flow are beyond this test.

The [earlier TV suite](https://github.com/sir-eloyou/quiz-game/blob/663b443/scripts/watch-recovery.browser.mjs) covered eight modes, pause, interruption, reconnect, hidden answers and revocation. The suite and watch page are unchanged at this baseline. No TV client was attached during this run. See the [separate browser review](https://github.com/sir-eloyou/quiz-game/tree/review/p1-cache-786c507/scripts/evidence/p1-cache).

## Results

|Round|Elapsed s|Answer + state burst p95 ms|Reveal polls|Reveal p95 ms|PIN reconnect p95 ms|Mean shared cores|Adapter RSS MiB|
|--:|--:|--:|--:|--:|--:|--:|--:|
|1|62.31|8125.9|1400|1435|17315.2|1.682|456.3|
|2|126.68|6601.5|2600|891.8|—|1.446|476.4|
|3|188.91|4063.5|2600|925.3|—|1.406|480.8|
|4|250.25|6351.3|2400|854.5|—|1.571|508|
|5|312.83|4041.6|1800|1584|12359.2|1.695|509.6|
|6|373.34|4894.6|2400|1404.2|—|1.416|511.4|
|7|436.46|5509|2400|1651.3|—|1.562|513.6|
|8|497.78|6366.5|2400|1352.2|—|1.554|513.6|
|9|558.71|5630.5|1600|1002.5|14828.9|1.671|513.9|
|10|622.95|7143.2|2400|1641.4|—|1.571|514|

**Correctness passed. Admission latency missed the 5 s goal.** Node 24.22.3, PostgreSQL 19.0, 622.95 seconds of gameplay, 29,839 HTTP attempts, 14 expected denials, zero unexpected errors and zero deadlocks. 22,000 staggered reveal reads, 600/600 seat restorations, 200/200 lost responses recovered, 2,000 conflicting duplicates left original answers intact. Eight stale finish retries left class balances unchanged.

PIN admission p95 was 23.622 s with 166 queued at peak. Reconnect p95 was 12.36–17.32 s. The median of round burst p95 values moved from 6.35 s to 5.63 s between halves, with substantial fluctuations. Reveal polling p95 ranged from 0.85 to 1.65 s. Adapter process RSS grew from 456 to 514 MiB at checkpoints, nearly flat in the last four rounds. CPU and group memory include other workspace processes. This one run cannot establish long-term memory stability or identify a sole bottleneck.

Next isolated comparison should separate pool wait from database execution under staggered vs simultaneous reconnect and examine answer vs poll latency separately. Preserve PIN verification and rate limits. Follow with the [physical classroom protocol](https://github.com/sir-eloyou/quiz-game/blob/review/p1-browser-786c507/scripts/evidence/p1-browser/classroom.md) before making capacity claims.

[First checkpoint](early.json) · [Final measurements and SQL manifest](results.json)
