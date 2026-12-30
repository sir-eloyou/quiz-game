# 200-seat targeted wave review

Main 786c507, Node 24, two shared cores, synthetic PostgreSQL 19 in memory, pool 24. Run as in [endurance](../p1-endurance/README.md) with CAPACITY_WEAK=1 and CAPACITY_WAVES=1 **instead of** CAPACITY_ENDURANCE. [Raw timing distributions](waves.json) and [correctness summary](summary.json). All values below are seconds, nearest-rank p95. Four successive rounds of one Classic game in ABBA order. The same 200 players answer, reconnect and poll in every round. Each wave completes before the next.

|Round|Scheduled read during write|Answer ack|Answer pool|Answer query|Scheduled read|Fresh read|Confirmed from click simulation|Ack >8s|
|---|---|---:|---:|---:|---:|---:|---:|---:|
|1|Yes|12.65|6.68|2.55|9.18|6.90|14.05|69|
|2|No|3.74|1.52|0.89|—|2.52|4.72|0|
|3|No|5.41|2.17|1.52|—|4.04|6.85|0|
|4|Yes|4.09|2.26|1.11|3.05|2.66|4.74|0|

Answer ack includes 10% deliberately lost responses and 500 ms retry. Direct and recovered distributions are separate in JSON. A scheduled read here starts alongside every write, an extreme collision model. A fresh state read follows completion of both and must show the correct seat answered. B omits the scheduled read, saving 200 of 600 initial operations. This models the best case of coalescing, not the frequency of collisions or the exact bounded browser change. The RPC harness waits up to 90 seconds, so 69 slow completions (49 direct) indicate exposure to the app's 8-second timeout, not observed browser failures. The time benefit reverses in the second pair. No reliable latency win.

|Round|Reconnect scheduling|State pool|State RPC|State from wave start|PIN pool|PIN RPC|PIN from wave start|
|---|---|---:|---:|---:|---:|---:|---:|
|1|Burst|2.98|3.90|3.91|16.69|19.55|19.55|
|2|Spread|<0.01|0.45|4.08|7.23|9.09|12.90|
|3|Spread|<0.01|0.68|4.30|7.03|8.73|12.61|
|4|Burst|1.75|2.38|2.38|10.49|12.36|12.36|

Separate reveal waves for saved-seat state and manual PIN rejoin. Spread offsets are (103 × seat index) modulo 4000 ms. RPC includes simulated 150–400 ms RTT, excluding stagger. From wave start includes stagger. Pool covers acquisition, query covers driver round trip including locks and local scheduling, held includes transaction setup and commit. Quantiles cannot be added. High queueing is visible, but CPU, lock and transport costs cannot be isolated from these measurements. Spreading lowers request-level tails without consistently shortening recovery from network return. Keep immediate reconnect and all verification. Manual admission 19.04 s missed 5 s.

4,787 requests, zero unexpected errors, eight intentional denials. All 800 rejoin tokens restored. 80/80 lost replies recovered, 800 conflicting duplicates preserved original answers, scores and class reward replay checks passed. Cross-class and other-teacher requests denied. No pre-reveal key, note or other seat answers in checked boards. No live activity or physical-device measurements.

Next test should replay the real 8-second client abort and reconciliation while the server commits late, including a round transition. Avoid changing auth, deadlines or reconnect scheduling based on these samples.
