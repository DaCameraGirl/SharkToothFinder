#!/bin/bash
# Writes the three macOS background services for the website. Usage: services.sh --print | --apply
# --print shows them and changes nothing. --apply needs the infrastructure owner's agreement first.
#   site     the web server, on this computer only
#   tunnel   its own SSH connection that offers the site to the production VM, on the VM's loopback only
#   monitor  every five minutes, writes healthy or not into logs/health.log
set -euo pipefail
H="${STF_HOME:-$HOME/SharkToothFinder-site}"; PORT="${STF_PORT:-3240}"; VM_PORT="${STF_VM_PORT:-3140}"
SSH_CONFIG="${STF_VM_SSH_CONFIG:-$HOME/.lima/cheetah/ssh.config}"; VM="${STF_VM_HOST:-lima-cheetah}"
AGENTS="$HOME/Library/LaunchAgents"

plist() {  # name, extra keys, then the command
  local name="$1" extra="$2"; shift 2
  echo '<?xml version="1.0" encoding="UTF-8"?>'
  echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
  echo "<plist version=\"1.0\"><dict><key>Label</key><string>com.dacameragirl.sharktoothfinder.$name</string><key>ProgramArguments</key><array>"
  for a in "$@"; do echo "<string>$a</string>"; done
  echo "</array><key>EnvironmentVariables</key><dict><key>STF_PORT</key><string>$PORT</string><key>STF_HOME</key><string>$H</string><key>STF_ROOT</key><string>$H/current</string></dict>"
  echo "<key>RunAtLoad</key><true/>$extra<key>StandardOutPath</key><string>$H/logs/$name.log</string><key>StandardErrorPath</key><string>$H/logs/$name.log</string></dict></plist>"
}
always='<key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer>'
one() {
  case "$1" in
    site) plist site "$always" "$H/bin/caddy" run --config "$H/bin/Caddyfile" --adapter caddyfile;;
    tunnel) plist tunnel "$always" /usr/bin/ssh -F "$SSH_CONFIG" -o ControlMaster=no -o ControlPath=none -o ExitOnForwardFailure=yes \
      -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -N -R "127.0.0.1:$VM_PORT:127.0.0.1:$PORT" "$VM";;
    monitor) plist monitor '<key>StartInterval</key><integer>300</integer>' /bin/bash -c "echo \$(date +%FT%T) \$(/bin/bash '$H/bin/remote.sh' status 2&gt;&amp;1) &gt;&gt; '$H/logs/health.log'";;
  esac
}
case "${1:-}" in
  --print) for s in site tunnel monitor; do one $s; done;;
  --apply)
    for f in caddy Caddyfile remote.sh; do [ -f "$H/bin/$f" ] || { echo "Missing $H/bin/$f"; exit 1; }; done
    mkdir -p "$AGENTS" "$H/logs"
    for s in site tunnel monitor; do
      f="$AGENTS/com.dacameragirl.sharktoothfinder.$s.plist"
      one $s > "$f"; plutil -lint "$f"
      launchctl bootout "gui/$(id -u)" "$f" 2>/dev/null || true
      launchctl bootstrap "gui/$(id -u)" "$f"
    done;;
  *) echo "Usage: services.sh --print | --apply"; exit 2;;
esac
