#!/bin/bash
# Full release cycle on this computer: install, bad checksum, broken release, rollback, headers. Usage: test.sh <caddy program>
set -euo pipefail
caddy="$1"; here="$(cd "$(dirname "$0")" && pwd)"; t="$(mktemp -d)"
export STF_PORT=3249 STF_HOME="$t/home"
py=$(command -v python3 || command -v python)
mkdir -p "$STF_HOME/releases/empty"; ln -s releases/empty "$STF_HOME/current"
STF_ROOT="$STF_HOME/current" "$caddy" run --config "$here/../Caddyfile" --adapter caddyfile > "$t/caddy.log" 2>&1 &
pid=$!; trap 'kill $pid; rm -rf "$t"' EXIT
fail() { echo "FAILED: $1"; tail -5 "$t/caddy.log"; exit 1; }
make() { mkdir -p "$t/$1"; cp -r "$here/../dist/." "$t/$1/"; echo -n "$1" > "$t/$1/release.txt"; [ "$2" = ok ] || rm "$t/$1/release.txt"; tar -czf "$t/$1.tgz" -C "$t/$1" .; sha256sum "$t/$1.tgz" 2>/dev/null | cut -d' ' -f1 || shasum -a 256 "$t/$1.tgz" | cut -d' ' -f1; }
r="$here/remote.sh"; at() { basename "$(readlink "$STF_HOME/current")"; }
a=$(make one ok); b=$(make two ok); c=$(make broken bad)
bash "$r" install "$t/one.tgz" "$a" one || fail "first install"
bash "$r" install "$t/two.tgz" "$a" two && fail "wrong checksum accepted"; [ "$(at)" = one ] || fail "changed after wrong checksum"
bash "$r" install "$t/two.tgz" "$b" two || fail "second install"
bash "$r" install "$t/broken.tgz" "$c" broken && fail "broken release accepted"; [ "$(at)" = two ] || fail "broken release stayed live"
bash "$r" rollback; [ "$(at)" = one ] || fail "rollback"
bash "$r" status
u="http://127.0.0.1:$STF_PORT"
for p in / /privacy /terms /support /style.css /healthz; do [ "$(curl -s -o /dev/null -w '%{http_code}' "$u$p")" = 200 ] || fail "$p"; done
[ "$(curl -s -o /dev/null -w '%{http_code}' "$u/nothing")" = 404 ] || fail "missing page is not 404"
[ "$(curl -s --path-as-is -o /dev/null -w '%{http_code}' "$u/../../../previous")" != 200 ] || fail "file outside the site was served"
h=$(curl -sI "$u/" | tr 'A-Z' 'a-z')
for x in content-security-policy strict-transport-security x-content-type-options referrer-policy permissions-policy; do grep -q "^$x:" <<< "$h" || fail "header $x"; done
grep -q "^server:" <<< "$h" && fail "server name shown"
echo "Release cycle OK"
