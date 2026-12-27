#!/bin/bash
# Runs on the web host. Usage: remote.sh install <release.tar.gz> <sha256> <name> | rollback | status
# Everything lives in $STF_HOME. Nothing outside it is read or changed.
set -euo pipefail
H="${STF_HOME:-$HOME/SharkToothFinder-site}"
URL="http://127.0.0.1:${STF_PORT:-3240}"
mkdir -p "$H/releases" "$H/logs"

healthy() {  # the running server must answer with the release we expect
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    [ "$(curl -fsS -m 3 "$URL/release.txt" 2>/dev/null || true)" = "$1" ] && curl -fsS -m 3 -o /dev/null "$URL/" && return 0
    sleep 1
  done
  return 1
}
point() { ln -sfn "releases/$1" "$H/current"; }
now() { [ -L "$H/current" ] && basename "$(readlink "$H/current")" || true; }

case "${1:-}" in
  install)
    file="$2"; want="$3"; name="$4"
    case "$name" in *[!A-Za-z0-9-]*|'') echo "Bad release name"; exit 2;; esac
    got=$( (shasum -a 256 "$file" 2>/dev/null || sha256sum "$file") | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "Checksum does not match. Nothing changed."; exit 1; }
    [ -e "$H/releases/$name" ] && { echo "Release $name already exists. Nothing changed."; exit 1; }
    mkdir "$H/releases/$name"
    tar -xzf "$file" -C "$H/releases/$name"
    old=$(now)
    point "$name"
    if healthy "$name"; then
      [ -n "$old" ] && echo "$old" > "$H/previous"
      echo "Live: $name"
    else
      if [ -n "$old" ]; then point "$old"; echo "New release failed its check. Still on $old."
      else echo "The server is not answering at $URL. Start it, then run status."; fi
      exit 1
    fi;;
  rollback)
    old=$(cat "$H/previous" 2>/dev/null || true); cur=$(now)
    [ -n "$old" ] && [ -d "$H/releases/$old" ] || { echo "No earlier release to return to."; exit 1; }
    point "$old"; echo "$cur" > "$H/previous"
    healthy "$old" && echo "Live: $old" || { echo "$old is selected but not answering."; exit 1; };;
  status)
    cur=$(now); healthy "$cur" && echo "Healthy: $cur" || { echo "Not healthy: ${cur:-no release}"; exit 1; };;
  *) echo "Usage: remote.sh install|rollback|status"; exit 2;;
esac
