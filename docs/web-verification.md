# Web verification checklist

Review only. Baseline bdb562e. The password implementation is ported from 1477f9a. Verify in a fresh local checkout using only synthetic fixtures. Never point these tests at Vercel, hosted Postgres or a shared Supabase project.

## Browser checks

Use Node 24. Use a clean checkout without environment files. Both fixture ports must be free.

```sh
set -eu
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic-test-only
export AUTH_SITE_URL=http://127.0.0.1:3000
export AUTH_RECOVERY_SECRET="$(node -p 'crypto.randomUUID()+crypto.randomUUID()')"
npm install --no-audit --no-fund
npm run typecheck
npm run build
npm install --no-save --ignore-scripts pg@8.16.3 playwright@1.58.2
npx playwright install chromium
node_modules/.bin/next start --hostname 127.0.0.1 > /dev/null 2>&1 &
app=$!
trap 'kill "$app" 2>/dev/null || true' EXIT
curl --retry 15 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:3000/login >/dev/null
(
 node scripts/password-auth-fixture.mjs >/dev/null 2>&1 &
 fixture=$!
 trap 'kill "$fixture" 2>/dev/null || true' EXIT
 sleep 1
 kill -0 "$fixture"
 node scripts/password-auth.browser.mjs
)
node scripts/student-identity.browser.mjs
node scripts/linked-room.browser.mjs
node scripts/linked-rewards.browser.mjs
```

Inspect password-auth-preview for phone, tablet and desktop evidence. Review owner-admin authorization separately against a fresh fixture. Confirm ordinary users cannot self-approve and grade access does not follow guest accounts. Never upload raw auth logs, cookies, link URLs or filled passwords.

## Fresh Postgres exercise

In the same checkout with dependencies installed, run an ephemeral PostgreSQL 16 container bound only to loopback. An empty database is mandatory. Use a fresh container each run.

```sh
set -eu
container=$(docker run -d --rm -p 127.0.0.1:55492:5432 -e POSTGRES_USER=capacity_fixture -e POSTGRES_DB=capacity_fixture -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16)
trap 'docker stop "$container" >/dev/null' EXIT
until docker exec "$container" pg_isready -h 127.0.0.1 -U capacity_fixture >/dev/null; do sleep 1; done
CAPACITY_DATABASE_URL=postgresql://capacity_fixture@127.0.0.1:55492/capacity_fixture CAPACITY_SOAK=1 node scripts/classroom-capacity.test.mjs
```

Record capacity-audit/capacity-results.json, including each stage count, p95, failures and expected authorization rejections. The unexpected error rate is unexpected RPC errors divided by RPC attempts, including deliberate rejection checks in the denominator. Treat a failed run as incomplete. This exercises two rounds and 180 seconds of staggered reveal reads per size with synchronized bursts every tenth wave. It does not simulate a full school period, real devices, production rate limits, Realtime fanout, Vercel, SMTP or school Wi-Fi.

## Isolated mailbox acceptance

Use only a separately authorized nonproduction project and controlled test inbox. Keep shared SMTP, templates and production settings unchanged. Verify the exact approved callback origin and server-only recovery secret presence without displaying values. Start at Home → Menu → Sign in. Register a new test address, verify sign-in is blocked before confirmation, confirm from the same browser, check the intended return path, then sign out and sign in with the password. Request recovery from a logged-out session, open the newest link, change the password, confirm old credentials fail and the new password works. Retry the consumed links, try an expired link and a different browser without the PKCE verifier, and verify safe retry guidance. Request a magic link, verify original-tab behavior and the same account ID, then check class and public balances remain separate. Record only outcomes and redacted screenshots. No new provider changes without approval.
