# Mobile browser admission and recovery

App source 786c507fc8cc4c25bbf331d64c5a8f31f677d99f. Harness 9e241f45c2a352ba87a41e0b750a2ed8934ac184, tree c3263c1c1e980f1e163758bf0c157306b248639b. No product changes.

All 12 admissions and 12 returns passed the identity, final room count and single-join checks. The test used six rooms and eight synthetic accounts. Two solo trials per method in manual/linked/linked/manual order, then four isolated browser contexts per method submitting together. These are descriptive medians in seconds, not p95 estimates. The earlier RPC thresholds do not establish a browser pass.

|Contexts|Method|Home to form|Form ready|Submit to lobby|Home to lobby|Continue click|Home reload through return|
|---|---|---:|---:|---:|---:|---:|---:|
|1|Manual|1.85|0.98|2.16|4.99|3.77|6.30|
|1|Verified|2.10|2.21|2.19|6.50|4.56|7.02|
|4|Manual|3.32|2.91|3.35|9.49|9.69|16.59|
|4|Verified|4.10|3.93|4.18|12.02|7.80|12.41|

## Timing boundaries

Start on the loaded homepage. From the Join Game click measure time to visible code field, then through six-character input, admission checks, automated fields and scrolling the enabled submit button into view. Exclude time waiting for peers at the submit barrier. From submit wait for Connected and the visible Ready control plus two animation frames. Return by navigating home in the same tab and clicking Continue playing. Record both full return and link click to the same lobby criteria. Browser request durations in results.json run from request to requestfinished in ms. Includes background requests, excludes server-side auth calls. The read after preview and user is the hero read, distinct from homepage reads.

Single-context median short-code resolution took 301/302 ms manual/verified, room kind 327/322 ms, join 288/323 ms, first state 297/293 ms. Verified also performs preview (285 ms), user check and hero read before submit. Under four contexts verified admission RPC was faster (371 vs 667 ms), yet its full path was slower. Automated entry excludes human typing, a real advantage for linked students that this comparison cannot measure. Continue Playing currently uses a document navigation. No controlled evidence that changing it safely improves this flow. Do not remove verification or reuse stale seats.

## Reproduction and limits

Run the production Webpack build on 127.0.0.1:3513 with NEXT_PUBLIC_SUPABASE_URL pointing to http://127.0.0.1:54989 and a synthetic public key. This run used one build worker. Supply CAPACITY_DATABASE_URL pointing only to a disposable fresh localhost PostgreSQL cluster on 127.0.0.1 with database lobby_perf_fixture. Run node scripts/p1-browser.mjs with Node 24, pg, Playwright and /usr/bin/chromium. The adapter uses local synthetic auth sessions and repository admission RPCs, with empty ancillary reads. No hosted Supabase or actual login. The browser blocks non-loopback routes. Chromium 156, 390 × 844 touch viewport, 250 ms CDP latency, 4/1 Mbps download/upload, reduced motion, WebGL off. Request interception disables browser caching, potentially exaggerating reload costs. Browser, server and DB share two CPU cores. Four contexts are not four phones. No production inference, paid service or scoring retest.

Next P1 gate is the [school Wi-Fi and real device protocol](classroom.md). Repeat with normal caching and separate devices, including projector recovery. Compare full navigation against a separately tested client navigation only if return latency persists.
