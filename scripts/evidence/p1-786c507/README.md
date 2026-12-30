# Classic classroom network rehearsal

Base 786c507fc8cc4c25bbf331d64c5a8f31f677d99f. Harness f703ec64a001dc642e038c0a96024a17786b6cdb, tree 9ec14134ded41cd13bac5abfd68e198e1f71a66e. The only experimental SQL change skips a redundant success-counter reset when the locked row is already clean. No changes to credentials, verification, retry limits or app code.

## Reproduce

Use Node 24, pg, Playwright and a fresh disposable local PostgreSQL 19 cluster for each run. Use the synthetic fixture owner named synthetic. The setup creates fixture roles, schemas and tables and requires a new empty capacity_fixture on 127.0.0.1. Never use an existing project. Set CAPACITY_DATABASE_URL to that fixture. Run the following from the repository root, saving capacity-audit/capacity-results.json before starting the next run with a fresh cluster.

    CAPACITY_WEAK=1 P1_CANDIDATE=0 node scripts/classroom-capacity.test.mjs
    CAPACITY_WEAK=1 P1_CANDIDATE=1 node scripts/classroom-capacity.test.mjs

Both runs use the same checked-in migrations and review functions listed in setupInfo. The candidate additionally loads scripts/fixtures/p1-pin-writes.sql. No live database snapshot or production data. One sequential trial per variant on a shared two-CPU quota, 24 pooled connections, three room sizes, two rounds each. Each timed join, PIN rejoin, token state read and answer/poll burst adds deterministic 75–200 ms per direction. The adapter drops every tenth successful answer reply after commit and the client retries after 500 ms. It also sends a conflicting duplicate for every answer. The fixture checks original answer values, scores, seat IDs, token rejection, single transitions and reward replay. One invalid seat and three other invalid operations per room are expected to fail. Drop recovery is counted separately from unexpected failures.

Timings cover the local HTTP adapter and SQL, excluding browser navigation, login, room-code resolution and rendering. Existing-token reconnect measures an authorized state read during reveal. The isolated PIN check includes queue time but excludes room logic and injected network delay. Do not add percentiles or treat the two trials as causal proof. No school Wi-Fi, hosted Supabase, physical devices or sustained endurance run.

## Results

Do not deploy this candidate. Both manual PIN waves missed the targets at every size. Existing seat reads met all three thresholds in both trials.

|Variant|Seats|Join p95 s|PIN rejoin p95 s|Seat read p95 s|Join pool wait p95 s|PIN check only p95 s|
|---|---:|---:|---:|---:|---:|---:|
|baseline|50|5.362|3.894|0.647|2.310|3.207|
|baseline|100|5.755|5.013|0.930|3.997|5.202|
|baseline|200|13.085|14.498|3.779|10.328|12.153|
|candidate|50|6.139|4.078|0.745|2.946|2.232|
|candidate|100|8.770|7.554|1.513|5.816|4.400|
|candidate|200|13.962|12.191|3.662|11.188|10.851|

Each trial recorded 3,742 HTTP attempts, 12 expected rejections, zero unexpected errors or deadlocks and 70/70 recoveries. The join targets are under 2/3/5 seconds. PIN verification alone with queueing exceeded those thresholds. At 200 seats the baseline pool wait reached 10.33 seconds p95. The 24 slots fill while verification competes for two CPU cores. Skipping the redundant write produced no consistent benefit.

Next gate: repeat alternating runs on isolated representative hardware and compare the existing verified account path with PIN fallback. Keep existing PIN safeguards. Validate classroom Wi-Fi separately.
