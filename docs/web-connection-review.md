# Covenant Quest Web — connection & classroom continuation
Review only; not deployed. Base: ddabcf4554c3f8865099333d0e6269b6b2b728da (branded email and prior web auth preserved). Exact capped Codex source/archive was not exposed in its thread attachments or Library and is not on any remote Git ref; this local branch rebuilds only the verified missing parts. Existing draft storage, classroom seat tokens, linked access, authoritative scoring, hero rewards, game modes, animations and TV flows are reused.

## Master checklist
- **Phase 1 / Performance:** Data Saver preference (lightweight hero illustrations, no optional 3D prewarm, fewer idle student/match polls), wake promptly on online/visibility, timeout and bounded backoff. Normal host and active unanswered round polling retained. Join throughput improvement is **not claimed**; previous main already moves PIN checking outside its critical room lock. Measure live-like 50/100/200 player join and Wi-Fi again before making p95 promises.
- **Phase 2 / Reliability:** Existing exact classroom pending-answer replay retained; tab-memory fallback added, queued response reconciles same seat/round first; Find Match safely retries the same answer only after reading the same confirmed active/unsubmitted round; if already accepted no write retry. Linked and PIN Continue Playing work. Real Gmail password reset and sign-up templates are separately released; actual physical classroom network readiness is still to verify.
- **Phase 3 / Live classroom:** Existing host room roster snapshots and History rematch flow reused; counters joined/enrolled/not joined, teacher-only recent signal status (>15s = no recent signal, not necessarily disconnected), original active class defaults to rematch with explicit chooser, new PIN. Single teacher-only +10s per active question, no already-accepted score change. Host/PIN/linked student/TV share server timing; paused/expired/stale/duplicate actions fail; late correct answers use the original score floor. Teacher-only recent status has no raw credentials, student IDs or exact timestamps and is never returned to TV/player. New controls hide safely when the review SQL is absent.
- **Phase 4 / Progression:** Hero XP, unlocks, achievements, missions, public and separate classroom rewards already in live main. Further review of reward fairness/end-to-end real class pending; no duplicate wallet built.
- **Phase 5 / Smart creator:** AI and document imports already exist; question-bank/reusable import reliability review pending.
- **Phase 6 / Gameplay:** Existing projector and eight-mode ceremonies preserved; Continue Playing improved here. Further mode latency/transition work remains separate.
- **Phase 7 / Maintenance:** Local new regression tests included; private GitHub CI intentionally not triggered. Live endurance and physical classroom/Wi-Fi test outstanding.
- **Phase 8 / Offline LAN Multiplayer:** Future roadmap only, not implemented in this candidate.

## Release sequence (approval required)
1. Verify current live Git main and compare exact diff; rebase if another approved release landed. No production auth/account/email changes.
2. Before production migration, test isolated latest linked/public reward and existing active-room schema. Require no active games for deployment or rollback; review SQL uses lock timeout and guarded existing function anchors. Apply supabase/review/room_connection_controls.sql only after separate migration approval; no database or real roster data copied.
3. Publish frontend candidate after all isolated and production smoke checks. If rollback needed, wait until extended active rounds finish first, then apply supabase/rollback/room_connection_controls.sql; it refuses active extended rounds and unexpected function definition changes. Existing results/points are not edited.
4. Verify real host, player and TV in a synthetic owned class; test on actual weak Wi-Fi and 50+ players only with consent. Do not claim capacity or actual device behavior from local fixtures.

## Verification
- New connection-controls.test.mjs replays complete migration chain + actual student identity/linked room/rewards patches in disposable PGlite: 56 SQL assertions (authorization, one +10, prior-score preservation, expiry, pause, stale round, auto-next, late score floor, host/player/TV parity, exact original function rollback). Parallel calls are queued by this PGlite fixture, not a multi-connection hosted capacity test.
- New connection-policy.test.mjs: 21 checks. Existing draft/seat recovery, race transitions and sound planning regressions pass.
- npm run typecheck passed. Browser fixture uses a local Next app with mock data; no hosted write, account creation, or CI.

### Browser evidence
- 56 actual classroom browser assertions across independently completed lanes: teacher lobby, attendance/recent signals, +10s controls at 320/390/768/1366px; PIN lost/unsubmitted answer and offline/online recovery; linked Continue Playing; original class rematch and newly returned room PIN.
- 36 actual Find Match browser assertions across group/1v1, accepted-but-lost/unaccepted-retry cases, reload, same-token/round and no duplicate accepted answer.
- Existing classroom-test.mjs full SQL suite passed (learning game types, 50 seats/100 submissions/50 saved grades, original permissions, Auto Next, race, hero rewards, progression).
- Local headless Chromium disabled WebGL for fixture consistency: actual UI, not a measured mobile 3D/bandwidth benchmark. The 50/100/200-player throughput and classroom Wi-Fi checks remain pending.
