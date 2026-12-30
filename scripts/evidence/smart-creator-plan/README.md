# Smart Quiz Creator review

**Decision** — Leave real AI generation unverified. No already authorized, demonstrably free integration was found. This is a source and checklist review of [main 786c507](https://github.com/sir-eloyou/quiz-game/tree/786c507fc8cc4c25bbf331d64c5a8f31f677d99f). The [document fixes](https://github.com/sir-eloyou/quiz-game/tree/a29fdc27efb2c97d6eee2fa8128ee921626ee9ed/scripts/evidence/real-documents) are separate review work. No external AI request, credential retrieval, project settings change, quota reservation or deployment was performed.

## Cost and authorization

- [Smart creator](../../../src/classroom/Smart.tsx) takes a teacher-supplied Gemini key and billing-disabled confirmation per request. It clears both inputs on submission. The server receives the key and lesson and forwards them to Google. The UI warns that Google may use free-tier content to improve its products. The demo points to sign-in. There is no default provider key lookup in this path.
- [Endpoint](../../../src/app/api/quiz-draft/route.ts) calls [getCurrentUser](../../../src/lib/supabase/server.ts), checks JSON, declared body length (150,000 bytes), source (30–24,000 trimmed characters), settings, key syntax and a client confirmation header. It checks authentication without a separate teacher-role assertion here. It allows 1–15 questions in English or Filipino across multiple choice, true/false, typed answer and multiple select.
- [Quota SQL](../../../supabase/migrations/20261225001630_quiz_ai_quota.sql) reserves one of 20 requests per authenticated user per UTC day before Google is called. Failed upstream attempts can consume a slot. Denied quota returns 429 and a failed quota check returns 503. This counter cannot guarantee a zero bill, especially when users share a Google project.
- [Provider client](../../../src/lib/gemini.ts) targets gemini-3.1-flash-lite with structured JSON, a 6,500 output-token ceiling, a 53-second timeout and no paid fallback or automatic retry. The key goes into a request header. The [existing test](../../../scripts/gemini-test.mjs) replaces fetch locally. Local generation and manually importing a ChatGPT response do not verify live Gemini. ChatGPT Plus does not supply Gemini quota.
- **Blocker** — The app does not attest billing status. There is no evidence of an approved test project with billing disabled, model access and available free quota. The current instruction also excludes all external AI calls. No project entitlement or live database configuration was assumed.

### Future one-request gate, only after separate approval

The project owner should verify billing is disabled and confirm current model eligibility and free quota in the owning Google project. Do not send keys in chat, reports, screenshots or source control. If any point is unclear, stop. With explicit permission for one external request, use an isolated signed-in synthetic teacher and the app's masked input. Choose one English multiple-choice question on a synthetic two-sentence lesson. Verify a real response, grounded answer and explanation, preview before add, and preserved edits when declining replacement. Record only model, result, status and count. Stop on rejection, quota error or uncertainty. Never enable billing, retry automatically, save a quiz or publish for this check.

## Proposed selection design — approval pending

Put **Choose pages** or **Choose slides** directly after local file reading in the existing Lesson tab. Keep the existing lesson and question preview untouched until the teacher applies the selection. Show a collapsible selection summary for short files. Open the selector automatically above 24,000 characters. Start with all units selected and explain how many characters to remove. Never truncate or send a request automatically.

Illustrative phone layout using synthetic values

    Water cycle.pdf                 120 pages
    Choose pages                 [Cancel import]
    [ 2–5, 8, 12–14                          ]
    [Select all]   [Clear]    [First pages that fit]
    ☑  2   Evaporation                   1,210
    ☑  3   Cloud formation               1,306
    ☐  6   Rainfall                      1,080
    …       [Show more pages]
    8 pages selected · 9,842 / 24,000
    [Preview text]         [Use selected pages]

- **Phone** — Single column, wrapping controls, labeled native checkboxes, 44 px touch targets, visible keyboard focus and a count announced on change. Keep actions reachable with the keyboard open. On tablet and desktop show the same list beside a read-only text preview. Use the existing dark theme and button styles.
- **Order and limits** — Show one-based PDF pages or actual PowerPoint presentation positions. For Word offer numbered paragraph groups with heading snippets because pagination depends on the renderer. Accept comma-separated units and inclusive ranges. Deduplicate and retain source order. Flag malformed, reversed or out-of-range input inline. Label blank or image-only units without renumbering. Count the exact assembled textarea value including separators using the existing JS length rule. Allow Apply only at 30–24,000 characters. Show excess or remaining characters. First pages that fit is explicit and skips no content silently. If one page is too long, offer editable local excerpt selection.
- **Draft safety** — Keep extracted units in memory only. Cancel, close, Escape, import failure or a superseding import discards the pending selection and prevents late writes. Retain the existing lesson, settings, staged prompts, edits and selections. Confirm before overwriting manually edited lesson text. Applying changes lesson text only. Generation remains a separate action with the existing Keep preview / Replace preview choice. Preserve current reload behavior for staged questions and settings. Tell teachers that files and lesson text require re-import after reload.
- **Privacy and scope** — Only the chosen, reviewed text goes into later generation or copy actions. No file, unselected text, or API key in draft storage. Keep existing 10 MiB upload, 120 PDF pages and Office archive limits. No OCR, automatic batching, extra provider requests or database changes.

### Acceptance before release

Reuse the real-document fixtures for a reordered slide deck, split Word runs and 120-page PDF. Check noncontiguous ranges, duplicates, empty pages, invalid input, one oversized unit and boundaries of 29, 30, 24,000 and 24,001 characters. Verify cancel during read and selection, replacement denial, rapid re-import, reload recovery and no stale text. Inspect outbound payloads using a local recording fixture only. Test 320, 390, 768 and 1440 px, keyboard navigation and screen reader announcements. These are proposed checks, not completed feature tests.
