set -euo pipefail
root=$PWD
out=$root/scripts/evidence/profile-hero-spacing
d=$(mktemp -d /dev/shm/profile.XXXXXX)
export PROFILE_PORT=3576 PROFILE_MOCK_PORT=54736 TMPDIR="$d" NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54736 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic PYTHONDONTWRITEBYTECODE=1
git rev-parse HEAD
git archive HEAD src scripts public package.json tsconfig.json postcss.config.mjs next.config.ts |tar -x -C "$d"
ln -s "$(realpath node_modules)" "$d/node_modules"
cd "$d"
node scripts/generate-characters.mjs > generated.log
node scripts/pdf-worker.mjs
node node_modules/next/dist/bin/next build --webpack >build.log 2>&1 || { tail -18 build.log;exit 1; }
grep -E 'Compiled successfully|Finished TypeScript|36/36' build.log
sed -i 's/54321/54736/g;s/3000/3576/g' scripts/responsive-review-fixture.mjs
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3576 >server 2>&1 &
app=$!
node scripts/responsive-review-fixture.mjs >mock.log 2>&1 &
mock=$!
cleanup() {
  local status=$? a=0 m=0
  trap - EXIT
  kill -TERM "$app" "$mock" || status=1
  wait "$app" || a=$?
  wait "$mock" || m=$?
  echo "Next exit $a, fixture exit $m after intentional SIGTERM"
  for n in "$a" "$m"; do
    if [[ $n != 0 && $n != 143 ]];then status=1;fi
  done
  if ss -lntH | grep -E ':(3576|54736) ';then status=1;else echo "Both ports released";fi
  exit "$status"
}
trap cleanup EXIT
sleep 3
kill -0 "$app" "$mock"
rc=0
python3 -u scripts/profile-hero-spacing.browser.py >run.txt || rc=$?
cat run.txt
echo "Python exit $rc"
if ((rc)); then exit "$rc";fi
test "$(grep -c '^PASS ' run.txt)" = 5
diff -u "$out/results.txt" run.txt
echo "All five measurements match the original review."

