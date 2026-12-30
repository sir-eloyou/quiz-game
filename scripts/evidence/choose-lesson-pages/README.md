# Choose pages and slides • isolated review

Based on 786c507 with the parser and cancellation work from a29fdc2. Design reference 1fc33cc. No production accounts or hosted services needed.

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
node scripts/pdf-worker.mjs
node node_modules/next/dist/bin/next build --webpack
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$CREATOR_PORT" &
pid=$!
trap 'kill "$pid"' EXIT
until curl -s -o /dev/null http://127.0.0.1:3574/; do sleep 1; done
node scripts/lesson-files.browser.mjs
node scripts/creator-flow.browser.mjs
```

The review build used one Next build worker and omitted unrelated static assets to fit temporary storage. The browser enters /classroom → Synthetic science review → Edit → Smart quiz creator. File parsing is real. A loopback fixture supplies the teacher and classroom. Playwright intercepts /api/quiz-draft in memory before network dispatch and returns a deliberate 503. The test checks the browser request, not a provider response.

## Coverage

- Real PDF pages, numbered Word sections (Word layout varies), and presentation-order PowerPoint slides. Ranges preserve original order and deduplicate. Blank pages retain their numbers. No OCR.
- Native keyboard Tab, Space, focus indicators, checkbox labels, live status attributes and text, 44 px minimum buttons and list rows, no horizontal overflow. See [320](pages-320.png), [390](pages-390.png), [768](pages-768.png) and [1440](pages-1440.png). Chromium 156 at CSS viewport widths, 900 px tall. No physical mobile keyboard or audible screen reader test.
- 29 and 24,001 blocked, 30 and 24,000 allowed. Excerpt editing, reset, first-fit, invalid ranges, cancel and overwrite refusal. Preview edits persist after Restore copy. Re-import the file after reload.
- The copy action embeds the lesson as JSON. Decode the final line before comparing newlines. Local recording deliberately checks selected text without a real key or any external AI call. No provider quality, billing, or live authorization test.
