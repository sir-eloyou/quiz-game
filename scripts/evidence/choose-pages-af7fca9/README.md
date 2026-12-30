# Choose pages and slides • isolated review

Integrated on af7fca9d0f7bd9454870b40a161450cc5407cd1d. Tested source 2597a2ad77a02348a70d70715448055c38ab66c3. All five application files and three test files match d702b9f exactly. No overlap with the release diff since 786c507. Supabase tree unchanged at 3e0195a2d4f3bedc6d30f92b27eda8594c9bceaa.

## Reproduce

Use an isolated checkout without .env files, Node 24, Chromium and a Python environment with reportlab, python-docx and python-pptx. Install the lockfile dependencies. Run from the repository root.

```sh
set -e
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54731 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic
export CREATOR_PORT=3574 CREATOR_MOCK_PORT=54731 QUIZ_TEST_BROWSER=/usr/bin/chromium
export DOCS="$(mktemp -d)/fixtures" DOC_OUT="$(mktemp -d)/pages"
python3 scripts/lesson-fixtures.py "$DOCS"
node scripts/lesson-range.test.mjs
node scripts/creator-test.mjs
node scripts/unified-hero-vault.test.mjs
node scripts/generate-characters.mjs
node scripts/scripture-mastery-models.test.mjs
node scripts/pdf-worker.mjs
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$CREATOR_PORT" &
pid=$!
trap 'kill "$pid"' EXIT
until curl -s -o /dev/null http://127.0.0.1:3574/; do sleep 1; done
node scripts/lesson-files.browser.mjs
node scripts/creator-flow.browser.mjs
```

The optimized build used tracked public assets and the generated PDF worker. Character generation ran separately in a disposable checkout for model validation. The browser enters /classroom → Synthetic science review → Edit → Smart quiz creator. File parsing is real. A loopback fixture supplies the teacher and classroom. Playwright intercepts /api/quiz-draft in memory before network dispatch and returns a deliberate 503. The test checks the browser request, not a provider response.

## Coverage

- Real PDF pages, numbered Word sections (Word layout varies), and presentation-order PowerPoint slides. Ranges preserve original order and deduplicate. Blank pages retain their numbers. No OCR.
- Native keyboard Tab, Space, focus indicators, checkbox labels, live status attributes and text, 44 px minimum buttons and list rows, no horizontal overflow. See [320](pages-320.png), [390](pages-390.png), [768](pages-768.png) and [1440](pages-1440.png). Chromium 156 at CSS viewport widths, 900 px tall. No physical mobile keyboard or audible screen reader test.
- 29 and 24,001 blocked, 30 and 24,000 allowed. Excerpt editing, reset, first-fit, invalid ranges, cancel and overwrite refusal. Preview edits persist after Restore copy. Re-import the file after reload.
- The copy action embeds the lesson as JSON. Decode the final line before comparing newlines. Local recording deliberately checks selected text without a real key or any external AI call. No provider quality, billing, or live authorization test.

## Integrated results

All suites passed. See [optimized build](build.txt), [document and selection checks](browser.txt), [creator regressions](regression.txt), [range, creator and 78 synthetic Hero Vault checks](unit.txt), and [generated Scripture Mastery asset checks](mastery.txt). The initial model check lacked generated GLBs. Running the normal character generator in an isolated copy resolved this prerequisite. Vault checks ran against disposable in-memory PGlite only. No live migration state was queried or changed. No deployment or external generation.
