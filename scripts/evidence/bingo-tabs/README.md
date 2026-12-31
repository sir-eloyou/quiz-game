# Scripture Bingo • isolated browser review

Main 3b06f5b9484fbe4661ce6b5529238051431d36b2. App through 691d0486d37ca6f8fc8b7b74ff4cc9165bd1579f. Build input 7cd5144fa7438aee917549bcc6087172ff8632d7 includes tests. Later changes are evidence and harnesses only.

From /demos choose Scripture Bingo. Pick Individual or Two teams **before** opening the Player tab. Use Open demo TV for a separate spectator tab. Start on Host, answer on Player, then reveal from Host. Allow pop-ups on localhost. All tabs must share the same browser profile and origin. Play as Student from Demos runs independently. The old HTML URL remains available directly.

| Evidence | Result |
|---|---|
| [Host](host.png) / [Player](cards.png) / [TV](tv-question.png) | 1366 / 390 / 768 CSS px. No login. One linked seat and 29 simulated players. |
| [Individual log](browser.txt) | All 30 scores matched at all five reveals. A duplicate submission followed by reload left the answer locked. A wrong answer left the total unchanged. Cards survived refresh. No Player key during open play. TV omitted keys, options and personal cards. Explicit TV stop invalidated viewing. |
| [Player result](player-podium.png) / [TV ceremony](tv-ceremony.png) / [final board](tv-final.png) | Reduced motion and Data Saver. Top three matched on Host and Player. TV reconnected to final scores. |
| [Host 3D](host-3d.png) / [TV leaderboard](tv-live-3d.png) / [TV podium](tv-winners-3d.png) | Software Chromium. Host had three live WebGL2 contexts after reload. The TV renderer marked three podium surfaces ready. |
| [Team log](team-tv.txt) / [full response window](shared.txt) | Separate five-round linked team run with early reveal, 320 Player and 1366 TV. With a longer window, 10 of 15 answered correctly on Team 1 and earned [one shared draw](shared-draw.png). |
| [Standalone Player](team-reveal.png) / [Host](host-team.png) | 320 and 390. Saved answer recovered after refresh. Resume timer continues a paused standalone round. |
| [Build](build.txt) / [regressions](regression.txt) / [projection](projection.txt) | Next production build and TypeScript passed. 11 existing tests including disposable SQL checks plus 3 deterministic projection tests. |

This is local rehearsal using the existing Room and Rehearsal scoring. Fixed cards and draws are derived from graded rounds. A five-question run rarely produces a line. Deterministic tests cover rows, columns, diagonals and stopping after a win. No extra cards, overtime, stored grades, currency, real identities or cross-device room. Browser requests restricted to local reads. No physical devices or hosted production verification.

## Reproduction

Use a clean checkout, Node 24, project dependencies and Chromium at /usr/bin/chromium. No environment files. In a local shell run the following and start the tests in another shell.

```sh
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54739 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic NEXT_TELEMETRY_DISABLED=1
node scripts/generate-characters.mjs
node scripts/pdf-worker.mjs
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3579
```

```sh
export BINGO_PORT=3579 BINGO_OUT=$(mktemp -d)
node scripts/bingo-tabs.browser.mjs
node scripts/bingo-team-tv.browser.mjs
node scripts/bingo-team-tv.browser.mjs --shared
node scripts/solo-baseline.browser.mjs
node --test --test-concurrency=1 scripts/{classroom-bingo,scripture-bingo-demo,scripture-demo,tv-action,tv-finals,room-tv}.test.mjs
node --test scripts/bingo-projection.test.mjs
```

See [remaining web checks](CHECKLIST.md).
