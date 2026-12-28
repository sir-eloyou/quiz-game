# Phase 8 Speed Hunt change and reversal

Review only. Production requires separate authorization. Use a dedicated, trusted psql connection (PGSERVICE configured outside the repository, direct database, authorized function owner with full table visibility). Run from the repository root. Use a single change operator, freeze other deployments and DDL, block new hosts and drain in-flight RPCs before either direction. Keep traffic paused through verification. A table lock cannot prevent already queued calls using an older function.

1. Confirm the database and app version. All desk_games rows including archived lobbies and paused games must be finished. Let hosts finish normally. Stop on stale rooms, never edit them to satisfy the gate. Back up the previous app build and take the snapshot below in a new private directory on an encrypted volume. Use the same shell for verification.

```bash
set -eu
umask 077
backup=$(mktemp -d "${HOME}/speed-hunt.XXXXXXXX")
export PGOPTIONS='-c search_path=pg_catalog,pg_temp -c row_security=off'
db() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
snapshot() {
  test "$(db -c "select count(*) from public.desk_games where phase is distinct from 'finished'")" = 0 || return 1
  db -c "select pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure) || ';'" > "$backup/$1.sql"
  db -c "select encode(sha256(convert_to(pg_get_functiondef('classroom_private.run(text,jsonb)'::regprocedure),'UTF8')),'hex')" > "$backup/$1.sha"
  db -c "select oid,proowner,proacl,prosecdef,proconfig from pg_proc where oid='classroom_private.run(text,jsonb)'::regprocedure;
    select oid,relacl,relrowsecurity,relforcerowsecurity from pg_class where relnamespace='public'::regnamespace order by oid;
    select * from pg_policies order by schemaname,tablename,policyname" > "$backup/$1.security"
}
snapshot before
test "$(cat "$backup/before.sha")" = a9f1af8f3365e944debeb367de890f607141024cfd1b08c896f11cdf151503d1
```

2. Review the backup and rehearse on a disposable clone. Stop on any difference including whitespace or server formatting. Never loosen the hash checks. Both SQL files use a five-second lock timeout, block desk_games writes, check for unfinished games under lock and verify the full definition before commit. On a SQL error the dedicated connection closes and rolls back. If the connection drops during commit, inspect the current fingerprint before proceeding.

```bash
db -f supabase/migrations/20261229120000_speed_hunt.sql
snapshot after
test "$(cat "$backup/after.sha")" = 95d1e09f3923cb74298e85b636165dfe005c44e3712a31fec526819027c36141
cmp "$backup/before.security" "$backup/after.security"
```

3. For reversal, again drain rooms and requests, pause traffic and stage the previous compatible application. Reuse the original backup directory and shell functions. The inverse SQL reconstructs the exact prior definition and rejects unrelated changes. Never execute the raw backup over unknown code.

```bash
snapshot pre_revert
cmp "$backup/after.sql" "$backup/pre_revert.sql"
cmp "$backup/before.security" "$backup/pre_revert.security"
db -f scripts/rollback/speed-hunt.sql
snapshot restored
cmp "$backup/before.sql" "$backup/restored.sql"
cmp "$backup/before.security" "$backup/restored.security"
```

4. Stop on any failed comparison. Confirm the compatible app and smoke-test in isolation before reopening. Neither SQL file changes stored answers, grades, quiz documents or Supabase migration history. Existing partial scores remain. Prevent hosting saved Phase 8 quizzes on incompatible clients. Coordinate release tracking separately to avoid a subsequent automatic reapply. Do not run a bulk migration push.
