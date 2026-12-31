# Profile • Main Hero spacing

Tested source 3c059b9aa53fd0b8ea83a3a79340c17da8903c18 on 58de53e33242916a7ede36f916d99255c7946469. The Main Hero card inherited grid stretch from its row. Its own align-self now uses start. The neighboring column, model stage, equipped appearance, link and card padding keep their existing styles.

| CSS width | Previous layout | Review layout |
| --- | --- | --- |
| 320 | [Before](before-320.png) | [After](after-320.png) |
| 390 | [Before](before-390.png) | [After](after-390.png) |
| 768 | [Before](before-768.png) | [After](after-768.png) |
| 1440 | [Before](before-1440.png) | [After](after-1440.png) |

The captures use the same local production-mode /profile scene, synthetic account, and equipped Dragon. For the before frame the test temporarily restores the single changed CSS property to its initial value (auto), then removes the override for the after frame. The animations can be in different poses. Measurements in [results](results.txt) include the 1 px card border. The remaining page background below a shorter card on wide screens belongs to the two-column layout.

## Reproduce

Use a disposable checkout with no environment files, Node 24, installed project dependencies, Python Playwright and Chromium. Set QUIZ_TEST_BROWSER to the Chromium path if different. Run the following from the repository root with ports 3000 and 54321 available.

```sh
set -e
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic NEXT_TELEMETRY_DISABLED=1
node scripts/generate-characters.mjs
node scripts/pdf-worker.mjs
node node_modules/next/dist/bin/next build --webpack
node scripts/responsive-review-fixture.mjs &
mock=$!
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000 &
app=$!
trap 'kill "$app" "$mock"' EXIT
sleep 3
python3 scripts/profile-hero-spacing.browser.py
```

Browser checks use Chromium with SwiftShader WebGL2, reduced motion, and 900 CSS px height. They do not measure physical GPU performance or screen reader speech. No live account, database, production deployment or paid service is required.

## Run details

Default ports were occupied. The successful run used 3576 and 54736 via PROFILE_PORT, PROFILE_MOCK_PORT, the build URL and corresponding port replacements in the temporary fixture server copy. Five checks completed with empty Python stderr and a successful Python exit (the shell printed results only in the success branch). The surrounding command session returned status 1 after printing the successful results during shutdown. Both temporary ports were closed on verification. The status discrepancy remains unexplained.

Desktop and tablet gaps dropped from 338.86 and 370.75 px to 19 px. Phones already used 14 px. The canvas retained its dimensions at every width. Keyboard Tab showed focus and Enter opened the Vault with Dragon equipped. Data Saver was also checked at 390 px.

### Independent rerun

[Clean run](recheck.txt) on f78ef90 matched every measurement. The earlier status 1 reproduces in the workspace login shell with just `set -e; exit 0`, without the app, tests, servers or cleanup. A standalone Bash child returns 0 with those same commands. The [rerun script](recheck.sh) uses a separate Bash process, waits on both temporary servers and checks port release. Python and wrapper both returned 0. The runner-specific discrepancy is isolated to login shell exit handling.
