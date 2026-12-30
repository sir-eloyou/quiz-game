# Covenant Quest web review

Base c40854ecef7d6e70098e0bd6760ae7f50eff2de3. Local branch review/stability-c408, code 989e40d. No production configuration, schema or data changes.

## Classic admission and reconnect

One burst per size on shared compute, temporary PostgreSQL 19, 24 pool connections, loopback HTTP adapter, two rounds. Nearest-rank p95 in seconds. Prior figures supplied in the checklist are context only. CPU scheduling and request timing can vary between runs.

|Seats|Previous join|Join|Goal|PIN-only control|PIN reconnect|Read after reconnect|
|---:|---:|---:|---:|---:|---:|---:|
|50|3.47|3.148|<2|2.636|2.553|0.317|
|100|5.19|4.589|<3|4.462|4.875|0.555|
|200|7.09|8.524|<5|10.806|10.627|2.187|

All admission goals remain open. The isolated PIN query alone exceeded all three targets. It ran after the game scenarios and its times cannot be subtracted from join latency. Keep password hashing and access controls intact. Next compare repeated runs under controlled CPU capacity and simultaneous polling. Prevent unnecessary PIN re-entry by retaining existing valid seat reconnect.

3,313 game requests, 0 unexpected failures, 3 intentional authorization denials. All seats recovered the same token. Conflicting answer replays, simultaneous reveals and advances, score checks, hidden keys and final XP/coin replay passed. Browser recovery was tested separately from these bursts.

Reproduce only with a new disposable local database named capacity_fixture and a vacant loopback port 54321. Set CAPACITY_DATABASE_URL to the loopback fixture DSN and CAPACITY_PROFILE=1, then run node scripts/classroom-capacity.test.mjs. The benchmark used a temporary copy with port 54376. It bootstraps fixture roles, repository migrations and the five linked student and classroom control SQL files listed in current.json. Discard the isolated instance afterwards.

## Changes and regression coverage

- Classroom reads cancel on offline or unmount. Writes retain the existing reconciliation logic. At an expired manual round the student polling interval now returns from 180 ms to 1.3 seconds, 2.4 seconds in Data Saver or 5 seconds hidden. The server still controls deadlines. These UI changes do not accelerate the SQL admission benchmark.
- Local Next build including TypeScript passed. Node ran 34 tests across 21 scripts, including 56 isolated control checks covering SQL replay and rollback, 50 saved grades for 50 students, late and wrong-round rejection, private access, owner review, public group and duel, TV revocation, racing and Auto Next.
- Built Chromium with synthetic services passed 56 classroom checks, 36 Find Match answer checks and six reconnect scenarios. Includes connected and stale status, Add Time, accepted response lost, unsent retry, linked Continue Playing and rematch. Existing spectator privacy, mode panels and endings retained. No second projector or queue added.
- Hero audit found 52 roster entries, 8 classic starters, 32 Scripture heroes and 12 collectible heroes. Level increases every 100 XP. Three daily goals award 5, 10 and 15 coins. Seven achievement badges and Spark, Wings and Nova at 200, 500 and 900 XP already exist. Keep class and public earning separate.
- Smart creator extracted text from synthetic PDF, DOCX and PPTX. Local generation previewed five questions. Excel accepted one valid row, skipped a duplicate and reported an invalid answer. Editing a staged bank question left its source intact. Mock Gemini success/error and copy/import checks passed. The new creator-flow.browser.mjs verifies same-tab manual retry after a rejected autosave. A refresh before successful save remains a risk. No private lesson content added to persistent browser storage.
- 45/45 guide and student preview cases passed across 320, 390, 768 and 1366 CSS pixels. Ten standard question types at each size, four combined Host/Solo/Word Search demo cases and one timed room. Opening Help did not submit an answer or stop the clock.

- Reward browser checks passed for linked shop and collection (90), class hero unlock and equip (102), linked Home/Profile hero and class isolation (132), and public rewards (143). Tested 320, 390, 768, 1024 and 1366 px, with 1024 omitted from Home/Profile hero checks. Updated the obsolete guest heading assertion to check the login destination, wallet return path and sign-in action. Mock account responses exercise the UI. Linked and public Supabase Auth plus PostgREST integration still needs a separate end-to-end run. Local browser fixtures used loopback ports 3400 and 54375, plus 54378 for auxiliary import tests. Home hero used software WebGL. Most other checks disabled WebGL.

## Release gates

Keep the branch local until approval. No SQL change or migration is required. To back out the candidate in a review branch, revert 989e40d and rebuild. No production rollback was performed. Before release repeat admission tests, measure long-running live rounds with reconnect under controlled bandwidth and verify real school Wi-Fi, low-end devices and physical TV. Separately authorize a fresh branded confirmation email test. Password reset was user-confirmed. No hosted stress, paid AI, production writes, auth changes, Android changes or CI release.

Keep LAN offline play on the future checklist. Start with a laptop-hosted Classic proof, local quiz download, PIN or QR, seat reconnect and durable local scores. Cloud sync and the other modes need separate review. Public matchmaking stays online.
