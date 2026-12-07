# deploy

Two ways to run the hub on a server. **systemd** units for one hub on one Ubuntu 24.04 server behind Cloudflare
Tunnel (spec `docs/specs/2026-11-23-hub-gd6-system-design.md`, section D): the tables and Install below. **Docker**, the
way the hub runs today (temporarily, on kham-server): "Docker on kham-server" further down. The full guide, environment
variables included, is [docs/hub-setup.md](../docs/hub-setup.md); what is still open before a public opening (off-site
backups, restore drill, alerts): [docs/roadmap.md](../docs/roadmap.md).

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

## Docker on kham-server (`make deploy`)

The hub also ships as one container (`Dockerfile` at the repo root: `node:24.23.0-bookworm-slim` pinned by digest,
only `hub/`, `lib/`, `web/`, the two office pages, the logo and the backup tool; no packages; runs as uid 10001, which
no host account has). On kham-server it follows that server's deploy standard (`docs/deploy-standard.md` in the
kham-server notes): Cloudflare Tunnel → Caddy on `127.0.0.1:8080` → `127.0.0.1:$PORT` → the hub, at
`https://terrarium.chanhkiet.site`.

| File | What it is |
|---|---|
| `app.conf` | The per-app values: name, domain, ports, health and version paths, verify command, pre-deploy backup |
| `compose.yml` | Becomes `/srv/apps/terrarium/compose.yml`: read-only root, `cap_drop: ALL`, no-new-privileges, loopback port, `./data/app:/data` |
| `env.example` | The names `.env` on the server needs (values only ever on the server, mode 600) |
| `deploy.sh`, `remote.sh` | The shared kit of kham-server, copied unchanged from the ielts app |

```bash
make deploy-bootstrap                         # once: app new terrarium, compose.yml, folders; lists missing .env names
make deploy REF=claude/hub-gd6                # off main: name the ref (HEAD must be that commit, tree clean)
make deploy-status | deploy-logs | deploy-rollback | deploy-dry-run
```

`make deploy`: hub tests on the Mac → `git archive` + `VERSION` → ssh → `sqlite3 .backup` of the live DB →
preflight build of the new image (nothing switched) → switch `src`, `app deploy terrarium` → container healthy,
`/healthz` 200 and `/version` = the shipped commit, locally and on the public URL → otherwise back to the previous
release. Every run adds a line to `/srv/deploy.log` and a ntfy message.

**`.env` on the server.** `HUB_TRUST_PROXY=cloudflare`: every request arrives through the tunnel and Caddy, which
pass `CF-Connecting-IP` on; the port is published on loopback only, so nothing else can set that header.
`HUB_PUBLIC_URL=https://terrarium.chanhkiet.site`; the Google OAuth client's redirect URI is
`https://terrarium.chanhkiet.site/auth/callback`. The hub refuses to start without the Google keys (no dev login on a
public URL). Optional `HUB_CONTACT_EMAIL`: the address `/privacy` and `/terms` give for questions (a plain address, or
the hub refuses to start); empty, they send people to the project's GitHub issues. It is not in `REQUIRED_ENV`.
`/privacy` states this deployment's backup times (hourly copies 48 h, pre-deploy copies 30 days, the nightly
app-backup 14 days) and that traffic passes through Cloudflare: change the texts in `hub/strings.js` (and
`docs/policy/`) when those change, e.g. once the off-site R2 copies run.

**First time on the server** (after `make deploy-bootstrap`, before the first `make deploy`): the container runs as
uid 10001 (no host account). `sudo install -d -o 10001 -g 10001 -m 711 data/app` (the host user may pass through but
not list or read it) and `sudo install -d -o 10001 -g kham -m 2770 data/app/backups` (the deploy kit's `mkdir -p` and
pruning work; the copies inside stay 0600, unreadable to the host user). Install the units in `deploy/kham/`:
`terrarium-backup.{service,timer,path}` and `terrarium-egress` + `.service` (commands at the top of each file): the
hub's containers (fixed subnet 172.30.77.0/24) can reach the Internet (Google sign-in) but no new connection to the
LAN, the host, other Docker networks or Tailscale.

**Caddy site** (`/etc/caddy/sites/terrarium.caddy`, from `app new`): keep `/metrics` off the Internet and hand the hub
only a client IP Caddy derived itself (Caddy trusts `Cf-Connecting-Ip` only from cloudflared on loopback):

```caddy
@metrics path /metrics
respond @metrics 404
reverse_proxy 127.0.0.1:<PORT> {
	header_up CF-Connecting-IP {client_ip}
	flush_interval -1
}
```

No `encode` and no access log on this site (streams; tokens and codes in query strings, SEC-15). `{client_ip}` is
only right with the server's global options, which kham-server has: `servers { trusted_proxies static 127.0.0.1/32
::1/128; client_ip_headers Cf-Connecting-Ip ... }` (Cf-Connecting-Ip first; cloudflared always sends it). Without
`trusted_proxies` every client would be 127.0.0.1 (one bucket for all); with X-Forwarded-For first, a client could
pick its own IP.

**Cloudflare** (zone `chanhkiet.site`): one rate-limiting rule (free plan) on `/auth/login` and `/api/v1/device/*`
per IP; Rocket Loader, Email Obfuscation and Auto Minify off for this host (they rewrite the page's scripts, which
the CSP and Trusted Types refuse); no Cache Everything. Browser Cache TTL: "Respect Existing Headers" (the hub
sends `/web/*` as `private, no-cache` with an ETag, so a deploy is seen on the next load; a fixed TTL would pin old
modules for hours).

**Data.** `/srv/apps/terrarium/data/app/hub.sqlite` (+ WAL), uid 10001, 0600. The container itself makes every copy
(`tools/hub-backup.mjs`: online backup + `PRAGMA integrity_check`) into its own `data/app/backups/`, so the host never
writes into a folder the container controls: `predeploy-*.db` before each deploy (10 kept, none past 30 days) and
`hub-*.sqlite` every hour and right after a removal, revoke or ban (`deploy/kham/terrarium-backup.*`, 2 days kept);
the server's app-backup (03:00, 14 days) tars them. Restore: stop the app, copy a backup over `hub.sqlite` (remove
`hub.sqlite-wal` and `-shm`, keep uid 10001 and 0600), `sqlite3 hub.sqlite "DELETE FROM sessions;"`, start it.
**Rollback across a schema change:** a release refuses a database from a newer schema (the security fixes moved
it 10 → 11), so `make deploy-rollback` past such a release needs the matching `predeploy-*.db` copied back first
(restore above). The container must be running for the pre-deploy copy; a stopped hub deploys without one.
**Off-site copies (zstd + age + R2, the systemd units above) are not set up on kham-server yet**: one disk holds
everything until they are.
