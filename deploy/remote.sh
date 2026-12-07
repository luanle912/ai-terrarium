#!/usr/bin/env bash
# deploy/remote.sh: the server half of the deploy kit. deploy.sh sends it over
# ssh as `bash -s -- <command> [args]`, preceded by `export NAME=value` lines
# for the app.conf values; nothing here is app-specific. With DRY_RUN=1 it is
# run on the Mac instead and only prints what it would do (it never touches
# the local disk or the network then).
#
# Commands: deploy <release-id> <short-sha> | rollback | status | logs |
#           bootstrap
set -euo pipefail

: "${APP:?}" "${DOMAIN:?}" "${APP_PORT:?}" "${SERVICE:?}" "${HEALTH_PATH:?}" "${VERSION_PATH:?}"
: "${APPS_ROOT:=/srv/apps}" "${SHARED_LOG:=/srv/deploy.log}" "${KEEP_RELEASES:=5}"
: "${KEEP_PREDEPLOY_BACKUPS:=10}" "${PREDEPLOY_BACKUP_DIR:=data/app/backups}" "${PREDEPLOY_BACKUP_CMD:=}"
: "${HEALTH_TIMEOUT:=240}" "${APP_DEPLOY_CMD:=app deploy \"\$APP\"}" "${REQUIRED_ENV:=}"
: "${PREFLIGHT_CMD:=}" "${PREFLIGHT_CLEANUP_CMD:=}"
: "${FROM_HOST:=unknown}" "${LOCAL_ELAPSED:=0}" "${DRY_RUN:=0}" "${LOG_LINES:=200}"
export APP

APP_DIR="$APPS_ROOT/$APP"
RELEASES="$APP_DIR/releases"
INCOMING="$APP_DIR/incoming"
APP_LOG="$APP_DIR/deploy.log"
LOCK="$APP_DIR/.deploy.lock"
STARTED=$SECONDS

dry() { [ "$DRY_RUN" = 1 ]; }
banner() { printf '\n==> [%s] %s\n' "$APP" "$*"; }
info() { printf '    %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

# run prints (dry run) or runs a command in APP_DIR, stdin closed.
run() {
	if dry; then
		printf '    + (cd %q &&' "$APP_DIR"
		printf ' %q' "$@"
		printf ')\n'
	else
		(cd "$APP_DIR" && "$@" </dev/null)
	fi
}

# runsh prints or runs a shell snippet in APP_DIR (app.conf commands).
runsh() {
	if dry; then
		printf '    + (cd %q && %s)\n' "$APP_DIR" "$1"
	else
		(cd "$APP_DIR" && bash -c "$1" </dev/null)
	fi
}

# lock holds .deploy.lock for the rest of the run: two deploys never overlap.
lock() {
	if dry; then
		info "+ flock -n $LOCK (held until the end)"
		return
	fi
	command -v flock >/dev/null || die "flock is missing on the server"
	exec 9>"$LOCK"
	flock -n 9 || die "another deploy of $APP is running (lock $LOCK)"
}

# current_release is the release directory src points at ("" when none).
current_release() {
	if dry; then
		echo "<current release>"
	elif [ -L "$APP_DIR/src" ]; then
		basename "$(readlink "$APP_DIR/src")"
	fi
}

# short_of prints the short commit of a release from its VERSION file.
short_of() {
	local rel="$1"
	if dry; then
		echo "<short sha of $rel>"
	elif [ -n "$rel" ] && [ -f "$RELEASES/$rel/VERSION" ]; then
		sed -n 's/^short=//p' "$RELEASES/$rel/VERSION" | head -n 1
	else
		echo "-"
	fi
}

# previous_release is the newest release older than $1 (names sort by time).
previous_release() {
	local cur="$1"
	if dry; then
		echo "<previous release>"
		return
	fi
	find "$RELEASES" -mindepth 1 -maxdepth 1 -type d ! -name '*.tmp' -printf '%f\n' 2>/dev/null |
		LC_ALL=C sort | awk -v cur="$cur" '$0 < cur { p = $0 } END { if (p != "") print p }'
}

# switch_src points src at releases/$1 atomically (rename of a symlink).
switch_src() {
	local rel="$1"
	if ! dry && [ -e "$APP_DIR/src" ] && [ ! -L "$APP_DIR/src" ]; then
		die "$APP_DIR/src is a directory, not a release link: run make deploy-bootstrap first"
	fi
	run ln -sfn "releases/$rel" src.next
	run mv -T src.next src
	info "src -> releases/$rel"
}

# container_state prints the health (or the state) of the service container.
container_state() {
	local cid
	cid="$(cd "$APP_DIR" && docker compose ps -q "$SERVICE" </dev/null 2>/dev/null | head -n 1)"
	[ -n "$cid" ] || { echo "missing"; return; }
	docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null ||
		echo "missing"
}

# local_base is http://127.0.0.1:<host port> of the service (from compose, not .env).
local_base() {
	local hp
	hp="$(cd "$APP_DIR" && docker compose port "$SERVICE" "$APP_PORT" </dev/null 2>/dev/null | head -n 1)"
	[ -n "$hp" ] || return 1
	echo "http://127.0.0.1:${hp##*:}"
}

# fetch prints the body of a GET (curl, else python3).
fetch() {
	if command -v curl >/dev/null; then
		curl -fsS --max-time 10 "$1"
	else
		python3 -c 'import sys, urllib.request; sys.stdout.write(urllib.request.urlopen(sys.argv[1], timeout=10).read().decode())' "$1"
	fi
}

# wait_healthy polls the container until healthy (HEALTH_TIMEOUT seconds).
wait_healthy() {
	if dry; then
		info "+ poll docker compose ps / docker inspect until $SERVICE is healthy (max ${HEALTH_TIMEOUT}s)"
		return 0
	fi
	local deadline=$((SECONDS + HEALTH_TIMEOUT)) state=""
	while [ "$SECONDS" -lt "$deadline" ]; do
		state="$(container_state)"
		case "$state" in
		healthy) info "container: healthy"; return 0 ;;
		unhealthy | exited | dead) break ;;
		esac
		sleep 3
	done
	info "container: ${state:-unknown} after $((SECONDS - deadline + HEALTH_TIMEOUT))s"
	return 1
}

# check_release checks health and version locally, then on the public URL.
check_release() {
	local want="$1" base body
	wait_healthy || return 1
	if dry; then
		info "+ GET http://127.0.0.1:<port>$HEALTH_PATH and $VERSION_PATH (commit $want)"
		info "+ GET https://$DOMAIN$HEALTH_PATH and $VERSION_PATH (commit $want)"
		return 0
	fi
	base="$(local_base)" || { info "no published port for $SERVICE:$APP_PORT"; return 1; }
	fetch "$base$HEALTH_PATH" >/dev/null || { info "local $HEALTH_PATH failed"; return 1; }
	body="$(fetch "$base$VERSION_PATH")" || { info "local $VERSION_PATH failed"; return 1; }
	case "$body" in *"\"commit\":\"$want\""*) info "local: healthy, version $want" ;;
	*) info "local: version is not $want"; return 1 ;; esac
	local i ok=0
	for i in 1 2 3 4 5 6; do
		if fetch "https://$DOMAIN$HEALTH_PATH" >/dev/null 2>&1 &&
			body="$(fetch "https://$DOMAIN$VERSION_PATH" 2>/dev/null)" &&
			[[ "$body" == *"\"commit\":\"$want\""* ]]; then
			ok=1
			break
		fi
		sleep 5
	done
	[ "$ok" = 1 ] || { info "public https://$DOMAIN: not healthy or not version $want"; return 1; }
	info "public https://$DOMAIN: healthy, version $want"
}

# record appends one line to the app's and the shared deploy.log and calls
# the notifier. No secret, env value or email ever goes in either.
record() {
	local short="$1" prev="$2" result="$3" msg="$4" prio="$5" stage="${6:-}"
	local dur=$((LOCAL_ELAPSED + SECONDS - STARTED)) from
	from="$(printf '%s' "$FROM_HOST" | tr -cd 'A-Za-z0-9._-')"
	local line
	line="$(printf '%s\t%s\t%s\t%s\t%s\t%s\t%s' "$(date -Iseconds)" "$APP" "$short" "$prev" "$result" "$dur" "${from:-unknown}")"
	[ -z "$stage" ] || line="$line$(printf '\t%s' "$stage")"
	msg="${msg//\{dur\}/${dur}s}"
	if dry; then
		info "+ append to $APP_LOG and $SHARED_LOG: <time> $APP $short $prev $result <seconds> ${from:-unknown}${stage:+ $stage}"
		info "+ notify \"$msg\" $prio (if notify exists)"
		return 0
	fi
	printf '%s\n' "$line" >>"$APP_LOG" || info "warning: cannot write $APP_LOG"
	if [ -e "$SHARED_LOG" ] || [ -w "$(dirname "$SHARED_LOG")" ]; then
		local created=0
		[ -e "$SHARED_LOG" ] || created=1
		if printf '%s\n' "$line" 2>/dev/null >>"$SHARED_LOG"; then
			[ "$created" = 0 ] || chmod 664 "$SHARED_LOG" 2>/dev/null || true
		else
			info "warning: cannot write $SHARED_LOG"
		fi
	else
		info "warning: $SHARED_LOG is missing and $(dirname "$SHARED_LOG") is not writable (see deploy/README.md)"
	fi
	if command -v notify >/dev/null; then
		notify "$msg" "$prio" </dev/null >/dev/null 2>&1 || info "warning: notify failed"
	fi
}

prune_releases() {
	local keep="$1" cur="$2" prev="$3"
	if dry; then
		info "+ keep the newest $keep releases in $RELEASES (never $cur or the previous one); remove the rest"
		return
	fi
	local n=0 rel
	while IFS= read -r rel; do
		n=$((n + 1))
		[ "$n" -le "$keep" ] && continue
		[ "$rel" = "$cur" ] || [ "$rel" = "$prev" ] && continue
		case "$rel" in "" | . | .. | */*) continue ;; esac
		rm -rf -- "${RELEASES:?}/$rel"
		info "pruned release $rel"
	done < <(find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | LC_ALL=C sort -r)
}

prune_backups() {
	if dry; then
		info "+ keep the newest $KEEP_PREDEPLOY_BACKUPS predeploy-*.db in $PREDEPLOY_BACKUP_DIR"
		return
	fi
	local n=0 f
	while IFS= read -r f; do
		n=$((n + 1))
		[ "$n" -le "$KEEP_PREDEPLOY_BACKUPS" ] && continue
		rm -f -- "$APP_DIR/$PREDEPLOY_BACKUP_DIR/$f"
	done < <(find "$APP_DIR/$PREDEPLOY_BACKUP_DIR" -maxdepth 1 -type f -name 'predeploy-*.db' -printf '%f\n' | LC_ALL=C sort -r)
}

valid_id() { [[ "$1" =~ ^[A-Za-z0-9._-]+$ ]] && [ "$1" != . ] && [ "$1" != .. ]; }

need_app_dir() {
	dry && return 0
	[ -d "$APP_DIR" ] && [ -f "$APP_DIR/compose.yml" ] || die "$APP_DIR is not set up: run make deploy-bootstrap"
}

# ---- deploy <release-id> <short-sha>: unpack the uploaded release, back up,
# preflight-build the new image, switch src, restart, verify, roll back on failure. ----
cmd_deploy() {
	local rel="$1" short="$2"
	valid_id "$rel" && valid_id "$short" || die "bad release id"
	need_app_dir
	lock
	local cur prev_short tarball="$INCOMING/$rel.tar.gz"
	cur="$(current_release)"
	prev_short="$(short_of "$cur")"
	info "running: ${cur:-none} (${prev_short})"

	banner "3/8 ship: unpack release $rel"
	if ! dry && [ ! -f "$tarball" ]; then
		record "$short" "$prev_short" failed "deploy $APP $short: FAILED — ship" high "ship"
		die "upload $tarball is missing"
	fi
	if ! dry && [ -e "$RELEASES/$rel" ]; then
		die "release $rel already exists"
	fi
	run mkdir -p "releases/$rel.tmp"
	if ! run tar -xzf "incoming/$rel.tar.gz" -C "releases/$rel.tmp" || ! run mv -T "releases/$rel.tmp" "releases/$rel"; then
		run rm -rf "releases/$rel.tmp"
		record "$short" "$prev_short" failed "deploy $APP $short: FAILED — ship" high "ship"
		die "cannot unpack the release"
	fi
	run rm -f "incoming/$rel.tar.gz"

	banner "4/8 backup before change"
	local stamp
	stamp="$(date +%Y%m%d-%H%M%S)"
	export BACKUP_FILE="$APP_DIR/$PREDEPLOY_BACKUP_DIR/predeploy-$stamp.db"
	run mkdir -p "$PREDEPLOY_BACKUP_DIR"
	if [ -n "$PREDEPLOY_BACKUP_CMD" ]; then
		if ! runsh "$PREDEPLOY_BACKUP_CMD"; then
			record "$short" "$prev_short" failed "deploy $APP $short: FAILED — backup" high "backup"
			die "pre-deploy backup failed: nothing was changed (release $rel is unpacked, src unchanged)"
		fi
		dry || [ ! -f "$BACKUP_FILE" ] || info "backup: $BACKUP_FILE"
	fi
	prune_backups

	banner "5/8 preflight: build the new image, nothing switched"
	if [ -z "$PREFLIGHT_CMD" ]; then
		info "no PREFLIGHT_CMD: skipped"
	else
		# REL is for the command; the running container and the src link stay as they are.
		export REL="$rel"
		if ! runsh "$PREFLIGHT_CMD"; then
			run rm -rf -- "releases/$rel"
			record "$short" "$prev_short" failed "deploy $APP $short: FAILED — preflight (nothing switched)" high "preflight"
			die "preflight build of $short failed: nothing was switched, running release unchanged (${cur:-none}), release $rel removed"
		fi
		info "preflight: image built, running release untouched"
	fi

	banner "6/8 build and restart"
	switch_src "$rel"
	local failed=""
	if ! runsh "$APP_DEPLOY_CMD"; then
		failed="build"
	else
		banner "7/8 verify release $short"
		check_release "$short" || failed="verify"
	fi

	[ -z "$PREFLIGHT_CLEANUP_CMD" ] || runsh "$PREFLIGHT_CLEANUP_CMD" >/dev/null 2>&1 || true
	if [ -z "$failed" ]; then
		record "$short" "$prev_short" ok "deploy $APP $short: ok ({dur})" low
		prune_releases "$KEEP_RELEASES" "$rel" "$cur"
		banner "done: $APP $short is live at https://$DOMAIN"
		return 0
	fi

	banner "8/8 ROLLBACK: $failed failed"
	if [ -z "$cur" ] || [ "$cur" = "$rel" ]; then
		record "$short" "$prev_short" failed "deploy $APP $short: FAILED — $failed (no previous release)" high "$failed"
		die "$failed failed and there is no previous release to go back to"
	fi
	switch_src "$cur"
	if runsh "$APP_DEPLOY_CMD" && check_release "$prev_short"; then
		info "back on $cur ($prev_short)"
	else
		info "WARNING: the previous release did not come back healthy either: check make deploy-logs"
	fi
	record "$short" "$prev_short" rolled-back "deploy $APP $short: ROLLED BACK — $failed" high "$failed"
	info "the pre-deploy backup is kept, not restored: $BACKUP_FILE (see deploy/README.md)"
	die "deploy of $short failed at $failed; rolled back to $prev_short"
}

# ---- rollback: back to the release before the running one. ----
cmd_rollback() {
	need_app_dir
	lock
	local cur prev cur_short prev_short
	cur="$(current_release)"
	[ -n "$cur" ] || die "src is not a release link: nothing to roll back"
	prev="$(previous_release "$cur")"
	[ -n "$prev" ] || die "no release older than $cur"
	cur_short="$(short_of "$cur")"
	prev_short="$(short_of "$prev")"
	banner "rollback: $cur ($cur_short) -> $prev ($prev_short)"
	switch_src "$prev"
	if runsh "$APP_DEPLOY_CMD" && check_release "$prev_short"; then
		record "$prev_short" "$cur_short" rolled-back "deploy $APP $prev_short: ROLLED BACK — manual" high
		banner "done: $APP $prev_short is live"
	else
		record "$prev_short" "$cur_short" failed "deploy $APP $prev_short: FAILED — manual rollback" high "rollback"
		die "the rolled-back release is not healthy: check make deploy-logs"
	fi
}

# ---- status: running version, health, container state, last deploys. ----
cmd_status() {
	need_app_dir
	if dry; then
		info "+ readlink src; cat releases/<current>/VERSION"
		run docker compose ps
		info "+ docker inspect health; GET http://127.0.0.1:<port>$VERSION_PATH"
		run tail -n 5 deploy.log
		return
	fi
	local cur base
	cur="$(current_release)"
	banner "status"
	info "release:   ${cur:-none}"
	if [ -n "$cur" ] && [ -f "$RELEASES/$cur/VERSION" ]; then
		info "shipped:   $(tr '\n' ' ' <"$RELEASES/$cur/VERSION")"
	fi
	info "container: $(container_state)"
	if base="$(local_base)"; then
		info "running:   $(fetch "$base$VERSION_PATH" 2>/dev/null || echo unreachable)"
	fi
	(cd "$APP_DIR" && docker compose ps </dev/null) || true
	if [ -f "$APP_LOG" ]; then
		info "last deploy: $(tail -n 1 "$APP_LOG" | cut -f1)"
		banner "last deploys (time, app, commit, previous, result, seconds, from)"
		tail -n 5 "$APP_LOG"
	else
		info "no deploy.log yet"
	fi
}

cmd_logs() {
	need_app_dir
	run docker compose logs --no-color --tail "$LOG_LINES" "$SERVICE"
}

# ---- bootstrap: idempotent first-time setup. Never creates, reads out,
# prints or overwrites .env: it reports whether it exists and which
# REQUIRED_ENV names have no value, by name only. ----
cmd_bootstrap() {
	banner "bootstrap $APP_DIR"
	if dry || [ ! -d "$APP_DIR" ]; then
		dry || command -v app >/dev/null || die "the server's app command is missing"
		if dry; then
			info "+ if $APP_DIR is missing: app new $APP --host $DOMAIN"
		else
			app new "$APP" --host "$DOMAIN" </dev/null
		fi
	else
		info "$APP_DIR exists: app new skipped"
	fi
	lock
	run mkdir -p releases incoming "$PREDEPLOY_BACKUP_DIR"
	if [ -n "${DATA_DIRS:-}" ]; then
		local d
		for d in $DATA_DIRS; do run mkdir -p "$d"; done
	fi

	# compose.yml from the kit (COMPOSE_B64); the old one is kept when it differs.
	if [ -n "${COMPOSE_B64:-}" ]; then
		if dry; then
			info "+ write compose.yml from deploy/compose.yml (old one kept as compose.yml.bak-<time> when different)"
		else
			printf '%s' "$COMPOSE_B64" | base64 -d >"$APP_DIR/compose.yml.next"
			if [ -f "$APP_DIR/compose.yml" ] && cmp -s "$APP_DIR/compose.yml" "$APP_DIR/compose.yml.next"; then
				rm -f "$APP_DIR/compose.yml.next"
				info "compose.yml: unchanged"
			else
				[ ! -f "$APP_DIR/compose.yml" ] || cp -p "$APP_DIR/compose.yml" "$APP_DIR/compose.yml.bak-$(date +%Y%m%d-%H%M%S)"
				mv "$APP_DIR/compose.yml.next" "$APP_DIR/compose.yml"
				info "compose.yml: installed"
			fi
		fi
	fi

	# src must be a release link: a plain directory from `app new` is set aside.
	if dry; then
		info "+ if src is a plain directory: mv src src.orig-<time>"
	elif [ -e "$APP_DIR/src" ] && [ ! -L "$APP_DIR/src" ]; then
		local keep
		keep="src.orig-$(date +%Y%m%d-%H%M%S)"
		mv "$APP_DIR/src" "$APP_DIR/$keep"
		info "src was a directory: kept as $keep (deploy replaces it with a release link)"
	fi

	if ! dry; then
		local owner
		owner="$(stat -c %U "$APP_DIR/data" 2>/dev/null || echo "?")"
		info "data owner: $owner (the container runs as uid $(id -u) by default)"
	fi

	banner ".env (names only)"
	if dry; then
		info "+ test -f .env; report mode and which of: $REQUIRED_ENV have no value"
	elif [ ! -f "$APP_DIR/.env" ]; then
		info ".env: MISSING. Create it (mode 600) from deploy/env.example with: $REQUIRED_ENV"
	else
		local mode missing="" n
		mode="$(stat -c %a "$APP_DIR/.env")"
		[ "$mode" = 600 ] && info ".env: present (mode 600)" || info ".env: present, mode $mode (want 600: chmod 600 $APP_DIR/.env)"
		for n in $REQUIRED_ENV; do
			grep -Eq "^[[:space:]]*(export[[:space:]]+)?${n}[[:space:]]*=[[:space:]]*[^[:space:]#]" "$APP_DIR/.env" ||
				missing="$missing $n"
		done
		[ -z "$missing" ] && info "required names: all set" || info "required names without a value:$missing"
	fi

	banner "server tools"
	if dry; then
		info "+ check docker, flock, sqlite3, curl, notify, app; $SHARED_LOG writable"
		return
	fi
	local tool
	for tool in docker flock sqlite3 curl notify app; do
		command -v "$tool" >/dev/null && info "$tool: ok" || info "$tool: missing"
	done
	if [ -w "$SHARED_LOG" ]; then
		info "$SHARED_LOG: writable"
	elif [ ! -e "$SHARED_LOG" ] && [ -w "$(dirname "$SHARED_LOG")" ]; then
		: >>"$SHARED_LOG" && chmod 664 "$SHARED_LOG" && info "$SHARED_LOG: created (664)"
	else
		info "$SHARED_LOG: not writable; once, as root: install -m 664 -o $(id -un) -g $(id -gn) /dev/null $SHARED_LOG"
	fi
	banner "bootstrap done"
}

main() {
	local cmd="${1:-}"
	shift || true
	case "$cmd" in
	deploy) [ $# -eq 2 ] || die "usage: deploy <release-id> <short-sha>"; cmd_deploy "$@" ;;
	rollback) cmd_rollback ;;
	status) cmd_status ;;
	logs) cmd_logs ;;
	bootstrap) cmd_bootstrap ;;
	*) die "unknown command: $cmd" ;;
	esac
}

main "$@"
exit
