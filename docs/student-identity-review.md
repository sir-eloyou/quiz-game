# Secure Student Account Linking — initial review slice

**Review only. Do not apply to any hosted production schema without separate approval.** Base: ae9404e5, which includes approved Live Activity.

## Flow and scope
- Existing verified Supabase account (current magic-link sign-in remains unchanged).
- My Classes → Link a class → teacher's random one-time-visible, reusable class-link code (expires seven days) + existing roster Student ID and private 6–12 digit PIN.
- Server checks live authenticated session, current class and roster, existing bcrypt PIN and retry lock, then records one active account per student and one student identity per class/account. Repeat submissions are idempotent.
- My Classes lists only linked records and lets student see their own recent 100 completed class results without repeatedly entering PIN. No classmate names, IDs, answers, tokens, raw PIN/hash, or account email.
- Teacher's own classes → Manage student links → generate/rotate class-link code, see roster status, explicitly unlink. Unlink blocks recovery until teacher resets PIN via existing roster. Existing PIN change automatically revokes a linked account, and current roster removal/archive invalidates access. Teacher can safely authorize recovery without moving grades.
- Legacy room/Student ID/PIN remains available to no-email students; generic class-share invites continue unchanged (verified identity is not automatic membership in private shared quiz library). No changes to Join Game, Hero Shop/coins, collection, gradebook ownership, scoring, existing records or access. Next phases can consume the shared identity service after approval.

## Threat model and controls

| Risk | Control |
|---|---|
| Raw storage/API exposure | Non-exposed student_identity_private schema; RLS on all three tables, no raw anon/auth/PUBLIC grants; one public SECURITY INVOKER wrapper, one private validated definer API; helper EXECUTE revoked |
| Session spoofing/stale user | auth.uid from signed JWT; current auth.sessions row bound to account, verified email, no anonymous auth, deleted/banned user rejected, time-box check; JWT expiry already validated by PostgREST; no user metadata authorization. Provider inactivity/timeout config still needs review |
| Guessing class/PIN or IDs | 128-bit expiring hashed code (rotate invalidates old; plaintext only returned to teacher once); generic error, dummy bcrypt on syntactically valid misses; max 8 claims/account/min and 300 globally, existing per-roster 5-failure/5-min retry lock; no PIN in local/session storage or DB link table |
| Double claim / race | Document → PIN → link row lock order, unique active user-per-class and one roster key, same account idempotent. No overwrites by competing account. Correct but stolen ID/PIN+code remains a possession credential risk; teacher issue unique PIN privately, revoke/reset if compromised |
| Access after removal/reset | On existing PIN hash changes and roster archive/removal, revoke; per-read recheck current roster, current PIN row, live session, link state; teacher unlink blocks claim until fresh PIN reset |
| Cross-class / grade leakage | Server derives owner,class,student from link, only own finished nonarchived nonguest aggregate results, no raw grades/tokens/other student identifiers, no reward mutations or transfer. Teacher operations owner-scoped, only names/IDs already in own roster, no personal account email |
| Privacy / future changes | No production test students, no production email sends, no account linking by name, no auth provider replacement. Logs must not capture request body credentials; review hosted provider settings before release. Existing project still uses Supabase, Neon not identity provider |

## Review / rollback
Local CI initializes official Supabase with repo baseline in a disposable directory; duplicate migration timestamps normalized in copies only, then exact Live Activity SQL and this review SQL applied. Uses synthetic local confirmed Auth users and real APIs; browser mock uses separate synthetic fixtures. Rollback candidate only:
```sql
begin;
drop trigger cq_student_identity_pin_reset on public.desk_pins;
drop trigger cq_student_identity_roster_update on public.desk_docs;
drop function public.quest_student_identity(text,jsonb);
drop schema student_identity_private cascade;
commit;
```
Production gates: inspect exact auth schema, RLS and existing trigger/grants; verify Data API excludes private schema; confirm provider expiry modes and privacy; back up/recovery plan (Free has no automatic backups); explicit separate migration/deploy approval, staged integration/retest current main and post-deploy smoke. Do not roll back/delete link records if real students already linked without an approved retention plan. This is not a full Hero Shop or automatic game identity migration.
