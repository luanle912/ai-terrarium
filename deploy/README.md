# deploy

systemd units for one hub on one Ubuntu 24.04 server behind Cloudflare Tunnel (spec
`docs/specs/2026-11-23-hub-gd6-system-design.md`, section D). The full guide, environment variables included, is
[docs/hub-setup.md](../docs/hub-setup.md).

| File | What it does |
|---|---|
| `hub.service` | The hub: `node hub/server.js` as user `terrarium`, sandboxed, data in `/var/lib/terrarium` (StateDirectory), secrets from `/etc/terrarium/hub.env`. Exactly spec D3 |
| `hub-backup.service` | One backup: `tools/hub-backup.mjs` (`backup()` + `PRAGMA integrity_check`) → `zstd` → `age -r` → `rclone copyto` to R2 (`hourly/` and `daily/`) → touch `/var/lib/terrarium/backup-ok` → optional ping. Settings in `/etc/terrarium/backup.env` (listed at the top of the file) |
| `hub-backup.timer` | Runs the backup every hour (at about :05) |
| `hub-backup.path` | Runs the backup as soon as the hub writes `/var/lib/terrarium/backup-now`: right after an account removal, an island removal, a device revoke or a ban, at most once a minute |

## Layout on the server

```
/opt/node/                        Node 24 from the official tarball (SHA checked), pinned
/opt/terrarium/releases/<tag>/    one checkout per release
/opt/terrarium/current            symlink to the running release
/etc/terrarium/hub.env            hub secrets and settings (root, 0600); a copy lives in the operator's password manager
/etc/terrarium/backup.env         backup settings (root, 0600)
/var/lib/terrarium/hub.sqlite     the database (HUB_DB)
/var/lib/terrarium/backup-ok      mark of the last good backup (HUB_BACKUP_MARK)
/var/lib/terrarium/backup-now     early-backup request written by the hub
```

## Install

```bash
sudo useradd --system --home /nonexistent --shell /usr/sbin/nologin terrarium
sudo apt install zstd age curl sqlite3    # rclone: the official .deb from rclone.org, pinned; sqlite3: restore + audit
sudo install -m 0644 deploy/hub.service deploy/hub-backup.service deploy/hub-backup.timer deploy/hub-backup.path \
  /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now hub.service hub-backup.timer hub-backup.path
sudo systemctl start hub-backup.service   # one backup now; then check: journalctl -u hub-backup -n 20
```

`hub.env` needs at least `HUB_DB=/var/lib/terrarium/hub.sqlite`, `HUB_BACKUP_MARK=/var/lib/terrarium/backup-ok` and
`HUB_TRUST_PROXY=cloudflare`; the hub writes `backup-now` next to `HUB_DB`, which is where `hub-backup.path` looks.

## Check the backup by hand

```bash
node tools/hub-backup.mjs --db /var/lib/terrarium/hub.sqlite --out /tmp/hub-copy [--mark <file>]
# prints the copy's path; exit 1 = the copy failed integrity_check (nothing is left), 2 = usage / no database
```
