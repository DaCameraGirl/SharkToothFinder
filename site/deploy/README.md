# Website deployment

**Not deployed.** It waits for the CheetahCloud owner to agree to the ports, and for Angela to add the hostname in Cloudflare.

The site is plain files with no scripts, forms, cookies or secrets. It runs in its own folder on the iMac and listens on that computer only.

| Piece | Proposed value |
|---|---|
| Folder | `~/SharkToothFinder-site` |
| Server | Caddy 2.11.9, checksum compared before use, `127.0.0.1:3240` |
| Into the production VM | its own SSH connection, VM loopback port 3140 |
| Public address | `sharktoothfinder.compassultra.com` to `http://127.0.0.1:3140` on the existing tunnel |

## Release

1. `python site/deploy/package.py <folder>` from a clean `main`. It prints the release name and SHA-256.
2. Copy the file to the iMac.
3. `remote.sh install <file> <sha256> <name>`. A wrong checksum changes nothing. If the new release does not answer, the old one stays live.

`remote.sh rollback` returns to the release before. `remote.sh status` checks the live one.

## First time only

1. Put `caddy`, `Caddyfile` and `remote.sh` in `~/SharkToothFinder-site/bin`.
2. `services.sh --print` shows the three background services. `services.sh --apply` starts them.
3. The first install says the server is not answering if it runs before step 2.

## Backups

Each release can be rebuilt from Git, and old releases stay in `releases`. There is no user data.

## Checks

`site/deploy/test.sh <caddy>` runs a full cycle: install, wrong checksum, broken release, rollback, pages and headers. It needs
Linux or macOS and runs in CI. The service files are checked for valid XML there, but have not been loaded on a Mac.
