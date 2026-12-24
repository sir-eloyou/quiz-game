# Classroom guide

Sign in, open **Teacher desk → Classes**, and add a section. Paste one ID, name and private numeric PIN per row or use an XLSX worksheet with those three columns. Preserve leading zeros as text. Give each student a distinct PIN in private. Re-enter the same ID and name with a new PIN to reset it. Five failed attempts lock a student out for five minutes. The roster never displays PINs.

Use **Import classic quizzes** to copy missing quizzes once. Existing six-digit games remain in Classic quizzes. Past guest nicknames are not matched to students. New sessions use seven digits and a class roster. Students join before the game starts. Rejoining with the same ID and PIN during play restores the seat.

Drafts autosave. For a picture, use PNG, JPEG or WebP under 10 MB. The optional square crop uses the center. Each upload uses a unique private object. A game snapshots its quiz and roster. Its image links last 24 hours, so start a new session for a later class. Reports refresh links using the owner's permissions. Removing a picture from a draft does not purge the object because historical reports can reference it.

The host reveals answers and advances manually. Students can retry an interrupted submission while the same round is open and time remains. Only answers received by the server before closure count. Multi-select requires the exact set, puzzles the exact order, matching the correct pair for each prompt. Typed answers ignore case and surrounding spaces. Pin targets use a radius of eight percentage points in normalized image coordinates. Polls and word clouds carry no grade. The host sees text responses on reveal, so review free text before projecting it.

Grades use correct scorable items divided by total scorable items. Unanswered items for attendees count as incorrect. The gradebook excludes unfinished and archived games, absences and ungraded activities. It groups retakes by quiz ID. Duplicate a quiz before substantially changing its content if it should count separately. Highest, latest and average settings do not erase attempts. Speed, double points and streak bonuses only affect the game leaderboard. Export from a session or from the gradebook. Use Print / PDF for a printable copy.

Music is opt-in on each browser. Enable it on the projector and leave it off on student phones. A browser interaction may be needed before effects can play. Music drops during questions, and an upward rank change plays one cue on reveal.

## Setup and verification

Use the Supabase public URL and public client key listed in .env.example. Apply all migrations in order. Keep classroom_private out of exposed schemas. The desk_pins table intentionally has no client policies. The classroom RPC checks teacher identity or student credentials. Use npm run test:classroom for a local PGlite exercise with disposable data and stub auth and storage schemas. Run npm run build, node scripts/check-characters.mjs and npm run typecheck before publishing.

Classroom sessions use polling and a per-session database lock for score changes. Test representative class sizes before a large event. Retain a protected backup per your school's retention policy. Archive hides records without deleting them.

## Projector and rehearsal controls

Open /demo or choose Try demo from the desk. Pick 30, 40 or 50 simulated students. The five practice questions run in memory only. Refresh to start over. Demo progress never enters a gradebook.

For a live classroom session, project the lobby QR code. Scanning opens the join form with the room code filled in. Students still enter their own ID and PIN. Start runs a three-second countdown. Pause freezes both the server clock and answer acceptance. Resume restores the remaining time. Skip removes this round's answers and points and excludes the question from grades. The host still advances manually. A lost connection can recover a queued answer only in the same tab, for the same seat and while the round is still open. Check for the saved confirmation.

Music is optional. Enable it from the game toolbar. It accelerates during the final ten seconds. Fullscreen uses the browser's fullscreen support when available, with a wider projector layout as fallback.

Apply 20261224175247_quiz_stage.sql after 0006_classroom.sql for these controls. The local classroom test also runs a synthetic 50-player room with duplicate submissions. PGlite executes database requests serially, so this is a correctness test, not a production capacity measurement.
