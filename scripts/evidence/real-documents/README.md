# Smart Quiz Creator document review

Baseline 786c507, browser test b4ee8e4. Candidate app 536ddae85afb6e3e32c8545bff4031468edcc71e. Local production builds with Chromium, real PDF.js worker, fflate and DOMParser. The teacher identity, existing quiz and storage responses use the synthetic classroom fixture. No external AI or database requests.

## Reproduce

Use the repository Node dependencies, Node 24, Chromium, Python 3 with reportlab 4.4.9, python-docx 1.2.0 and python-pptx 1.0.2. Run these commands on a disposable checkout with no live environment settings.

    export CREATOR_PORT=3574 CREATOR_MOCK_PORT=54731
    export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54731 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic
    export QUIZ_TEST_BROWSER=/usr/bin/chromium
    export DOCS=$(mktemp -d)
    export DOC_OUT="$DOCS/screen"
    python3 scripts/lesson-fixtures.py "$DOCS"
    node scripts/pdf-worker.mjs
    node node_modules/next/dist/bin/next build --webpack
    node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3574 &
    pid=$!
    node scripts/lesson-files.browser.mjs fixed
    node scripts/creator-flow.browser.mjs
    node scripts/creator-test.mjs
    kill "$pid"

For the baseline use the 786c507 app with b4ee8e4 scripts and pass baseline instead of fixed. Both runs used one Next build worker and a sparse asset directory containing the real PDF worker. The app is exercised at /classroom → Synthetic science review → Edit → Smart quiz creator → Lesson. The browser checks each numbered marker in sequence, not pixel layout of source documents. The test uses explicit Word page breaks and a split formatted run per page. It rewrites the PowerPoint slide list and independently opens it with python-pptx to verify the final slide is now first. Times are individual upload-to-ready observations, not performance targets.

## Verified results

[Baseline](baseline.log) failed reordered slides (first marker 1 instead of 100) and overwrote the existing lesson after the teacher hid the panel during a PDF import. There was no cancellation control. [Candidate](fixed.log) on test e5c0f07 passed all four documents in order, including the moved slide. It read 148,559 PDF characters, 66,239 Word characters and 33,599 characters per slide deck. The existing 24,000-character generation limit still requires shortening. No silent truncation.

All nine rejection cases preserved the original source and edited preview. These covered three malformed containers, invalid XML, three 10 MiB + 1 byte files, 121 PDF pages and expanded Word XML above 40 MiB. Each format passed cancellation. The test clicks during PDF processing and activates the Office cancel button immediately on insertion because Office parsing can finish rapidly. Cancellation is cooperative. Synchronous unzip or XML parsing may finish before a click is processed. Closing the panel during PDF extraction preserved the prior source. A subsequent import succeeded. Reload restored the edited question and left the raw lesson empty as designed. [Existing tests](regression.txt) passed.

[320](320.png) · [390](390.png) · [768](768.png) · [1440](1440.png) CSS px with zero measured horizontal overflow. Desktop Chromium viewport tests, no physical-device claim. The fixtures test text and paragraph order, not OCR, charts, tables, layout fidelity or nonstandard slide part paths. No production changes.
