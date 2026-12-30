# P1 paired classroom admission rehearsal

Application and SQL base 786c507fc8cc4c25bbf331d64c5a8f31f677d99f. Test commit ed6c0b3adc4a8e35d87d073f04b3b6b8c581efa3, tree abec55400f1c246e43f119e6eb23829f40496648. No application or migration changes. The prior unsuccessful counter-write candidate is excluded.

## Reproduction and scope

Run scripts/p1-paired.mjs with Node 24 and pg on Linux cgroup v2 using CAPACITY_DATABASE_URL pointing only to a new local 127.0.0.1 PostgreSQL lobby_perf_fixture database in a disposable empty cluster. The script creates test roles and schemas, applies the checked-in SQL and seeds 200 synthetic verified bindings. Stop and discard the fixture after testing. No live services. One shared 2-core quota, one 24-connection pool, one synthetic teacher and roster. At each size the order is manual, linked, linked, manual with fresh rooms. Caches and connection warmup may influence timings. The same test accounts return across waves. No limit resets.

Each row of results.json is one synchronized wave. For each seat, total is the elapsed time from simulated request start through response delay. Delay per direction is 75 + (seat index × 37 modulo 126) ms except for the PIN-only control. Queue measures pool acquisition. Transaction time includes local role and claim setup, database RPC, decoding and commit. All three are separate nearest-rank p95 milliseconds. Never add their percentiles. Wall is wave duration in ms. SharedCores estimates average whole-cgroup CPU usage over the wave, including background work.

Start with a canonical room code. Manual uses anonymous Student ID and PIN. Linked uses an already authenticated account, active class link and default Scripture hero. The script exercises room kind, linked-only preview and hero options, join, first state, a second authorized state read and a repeated join. There is a barrier between stages. State reads see a full lobby. This isolates per-stage cost, not click-to-render time. No short-code lookup, HTTP gateway, browser, real login, physical radio or projector. PIN-only includes queueing and normal database verification without injected delay or game writes.

Checks cover unique seats, identity after rejoin, own board entry, hidden student IDs and seat tokens on the board, no host access and foreign linked seat denial. No answers or rewards are submitted in this lobby comparison. The prior scoring test is separate.

## Results

75 measured waves, 1,400 initial seats, 1,400 rejoin checks, six expected foreign-link rejections and zero unexpected RPC errors. Values below are p95 seconds in pair order. The pass/fail gate applies to join alone.

|Players|Path|Target|Join|Gate|Repeat join|Session read|First state|Join pool wait|
|---|---|---|---|---|---|---|---|---|
|50|manual|<2|4.492 / 3.651|FAIL|3.773 / 3.254|0.676 / 0.483|0.710 / 0.450|2.996 / 2.016|
|50|linked|<2|1.633 / 0.774|PASS|0.621 / 0.570|0.675 / 0.598|0.788 / 0.901|0.726 / 0.197|
|100|manual|<3|9.220 / 7.788|FAIL|5.979 / 6.094|1.241 / 0.872|1.476 / 0.787|7.470 / 5.910|
|100|linked|<3|1.291 / 1.018|PASS|0.901 / 0.818|1.429 / 1.180|1.602 / 0.931|0.536 / 0.364|
|200|manual|<5|16.054 / 17.535|FAIL|9.924 / 18.331|3.321 / 3.030|4.770 / 4.549|13.756 / 15.533|
|200|linked|<5|2.050 / 3.953|PASS|2.346 / 1.709|4.194 / 3.222|2.370 / 2.649|1.356 / 2.755|

PIN-only controls at 50/100/200 seats (seconds): [2.4814000000000003, 4.907100000000001, 10.5603]

Manual verification saturates the shared CPU quota and requests queue behind the 24 pooled connections. Even without game writes or simulated delay, verification alone exceeds each target. Linked preview and hero reads add measurable work, but manual has fewer calls and worse admission latency. No evidence supports removing access checks or raising pool limits. Preserve both paths. Next measure full click-to-lobby latency and CPU headroom on representative isolated hardware before any production change.
