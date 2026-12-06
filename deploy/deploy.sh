#!/usr/bin/env bash
# deploy/deploy.sh: one-command deploy of this repo to its server, run on the
# Mac. Generic: the per-app values are in deploy/app.conf, the server half is
# deploy/remote.sh (sent over ssh, nothing is installed on the server).
#
#   deploy/deploy.sh [deploy] [--ref REF] [--dry-run]   verify, package, ship, back up,
#                                                       preflight build, restart, verify, auto-rollback
#   deploy/deploy.sh status | logs | rollback | bootstrap [--dry-run]
#
# Environment: SKIP_VERIFY=1 skips the local checks (loud warning).
# The repo is local-only: the source goes over ssh as a `git archive`, never
# by git push. .env never leaves the server and is never read here.
set -euo pipefail

KIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$KIT_DIR/.." && pwd)"
# shellcheck source=deploy/app.conf
. "$KIT_DIR/app.conf"
: "${APP:?app.conf: APP}" "${HOST:?app.conf: HOST}" "${MAIN_BRANCH:=main}" "${EXTRA_FILES:=}" "${VERIFY_CMD:=}"
: "${APPS_ROOT:=/srv/apps}"

DRY_RUN=0
REF=""
CMD=deploy
STARTED=$SECONDS

usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
banner() { printf '\n==> [%s] %s\n' "$APP" "$*"; }
info() { printf '    %s\n' "$*"; }

while [ $# -gt 0 ]; do
	case "$1" in
	deploy | status | logs | rollback | bootstrap) CMD="$1" ;;
	--dry-run) DRY_RUN=1 ;;
	--ref) [ $# -ge 2 ] || die "--ref needs a value"; REF="$2"; shift ;;
	--ref=*) REF="${1#--ref=}" ;;
	-h | --help) usage; exit 0 ;;
	*) die "unknown argument: $1 (see --help)" ;;
	esac
	shift
done
REF="${REF:-${DEPLOY_REF:-}}"

# remote_env is the export preamble of remote.sh: the app.conf values only.
remote_env() {
	local n
	for n in APP DOMAIN APP_PORT SERVICE HEALTH_PATH VERSION_PATH APPS_ROOT SHARED_LOG KEEP_RELEASES \
		KEEP_PREDEPLOY_BACKUPS PREDEPLOY_BACKUP_DIR PREDEPLOY_BACKUP_CMD HEALTH_TIMEOUT APP_DEPLOY_CMD \
		REQUIRED_ENV PREFLIGHT_CMD PREFLIGHT_CLEANUP_CMD DATA_DIRS FROM_HOST LOCAL_ELAPSED COMPOSE_B64 LOG_LINES; do
		[ -n "${!n+x}" ] && printf 'export %s=%q\n' "$n" "${!n}"
	done
	return 0
}

# remote runs remote.sh <args> on HOST over ssh; in a dry run it prints the
# ssh command and runs remote.sh locally with DRY_RUN=1 (prints only).
remote() {
	if [ "$DRY_RUN" = 1 ]; then
		printf '  $ ssh %s bash -s -- %s   # stdin: app.conf exports + deploy/remote.sh\n' "$HOST" "$*"
		(eval "$(remote_env)"; DRY_RUN=1 bash "$KIT_DIR/remote.sh" "$@")
		return
	fi
	{ remote_env; cat "$KIT_DIR/remote.sh"; } | ssh -o BatchMode=yes "$HOST" bash -s -- "$@"
}

FROM_HOST="$(hostname -s 2>/dev/null || hostname)"
export FROM_HOST

case "$CMD" in
status | logs | rollback)
	remote "$CMD"
	exit
	;;
bootstrap)
	COMPOSE_B64="$(base64 <"$KIT_DIR/compose.yml" | tr -d '\n')"
	remote bootstrap
	exit
	;;
esac

# ---------------------------------------------------------------- deploy ----
cd "$REPO"
[ "$DRY_RUN" = 1 ] && banner "DRY RUN: nothing is built, uploaded or changed"

banner "1/8 verify (local)"
git rev-parse --git-dir >/dev/null 2>&1 || die "not a git repository: $REPO"
if [ -z "$REF" ]; then
	branch="$(git symbolic-ref --quiet --short HEAD || true)"
	[ "$branch" = "$MAIN_BRANCH" ] || die "on '${branch:-detached HEAD}', not $MAIN_BRANCH: check out $MAIN_BRANCH, or pass --ref (REF=) to ship another ref"
	REF="$MAIN_BRANCH"
fi
COMMIT="$(git rev-parse --verify --quiet "$REF^{commit}")" || die "unknown ref: $REF"
# The checks run on the working tree, so it must be exactly the shipped commit.
[ "$(git rev-parse HEAD)" = "$COMMIT" ] || die "HEAD is not $REF ($COMMIT): check it out first so the checks test what ships"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
	git status --short --untracked-files=no >&2
	die "the working tree has uncommitted changes"
fi
SHORT="$(git rev-parse --short=7 "$COMMIT")"
info "ref $REF = $SHORT, tree clean"
if [ "${SKIP_VERIFY:-0}" = 1 ]; then
	printf '\n  !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!\n'
	printf '  !!  SKIP_VERIFY=1: shipping %s WITHOUT running: %s\n' "$SHORT" "$VERIFY_CMD"
	printf '  !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!\n\n'
elif [ -n "$VERIFY_CMD" ]; then
	if [ "$DRY_RUN" = 1 ]; then
		info "+ $VERIFY_CMD"
	else
		# make stops at the first failing target; so does bash -e.
		bash -c "set -e; $VERIFY_CMD" || die "verify failed: nothing was shipped"
	fi
fi

banner "2/8 package"
RELEASE="$(date -u +%Y%m%dT%H%M%SZ)-$SHORT"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/deploy-$APP.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
TARBALL="$WORK/$RELEASE.tar.gz"
{
	printf 'commit=%s\nshort=%s\nbuilt=%s\nref=%s\n' "$COMMIT" "$SHORT" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$REF"
} >"$WORK/VERSION"
extras=()
for f in $EXTRA_FILES; do
	case "$(basename "$f")" in .env | .env.* | *.pem | *.key | config.toml) die "EXTRA_FILES must not hold secrets: $f" ;; esac
	if [ -f "$f" ]; then extras+=("$f"); else info "extra file not present, skipped: $f"; fi
done
if [ "$DRY_RUN" = 1 ]; then
	info "+ git archive --format=tar $SHORT > $RELEASE.tar"
	[ ${#extras[@]} -eq 0 ] || info "+ tar -rf $RELEASE.tar ${extras[*]}"
	info "+ tar -rf $RELEASE.tar VERSION   # commit=$COMMIT short=$SHORT built=<now> ref=$REF"
	info "+ gzip -> $RELEASE.tar.gz"
else
	git archive --format=tar -o "$WORK/src.tar" "$COMMIT"
	# no macOS metadata (._ files, xattrs) in the archive
	export COPYFILE_DISABLE=1
	[ ${#extras[@]} -eq 0 ] || tar --no-mac-metadata --no-xattrs -rf "$WORK/src.tar" -- "${extras[@]}"
	tar --no-mac-metadata --no-xattrs -rf "$WORK/src.tar" -C "$WORK" VERSION
	gzip -1 -c "$WORK/src.tar" >"$TARBALL"
	rm -f "$WORK/src.tar"
	info "$RELEASE.tar.gz: $(du -h "$TARBALL" | cut -f1)"
fi

banner "3/8 ship to $HOST:$APPS_ROOT/$APP/releases/$RELEASE"
APP_DIR="$APPS_ROOT/$APP"
upload_cmd="test -f $(printf %q "$APP_DIR/compose.yml") || { echo 'not set up: run make deploy-bootstrap' >&2; exit 1; }; \
mkdir -p $(printf %q "$APP_DIR/incoming") && cat > $(printf %q "$APP_DIR/incoming/$RELEASE.tar.gz.part") && \
mv $(printf %q "$APP_DIR/incoming/$RELEASE.tar.gz.part") $(printf %q "$APP_DIR/incoming/$RELEASE.tar.gz")"
if [ "$DRY_RUN" = 1 ]; then
	printf '  $ ssh %s "%s" < %s.tar.gz\n' "$HOST" "$upload_cmd" "$RELEASE"
else
	ssh -o BatchMode=yes "$HOST" "$upload_cmd" <"$TARBALL" || die "upload failed: nothing was changed on the server"
fi

# 4/8 backup, 5/8 preflight, 6/8 build and restart, 7/8 verify, 8/8 rollback: on the server
# under one lock (remote.sh prints their banners).
LOCAL_ELAPSED=$((SECONDS - STARTED))
status=0
remote deploy "$RELEASE" "$SHORT" || status=$?
banner "total time: $((SECONDS - STARTED))s"
if [ "$status" -ne 0 ]; then
	printf '\n  DEPLOY OF %s %s FAILED: see the stage above.\n' "$APP" "$SHORT" >&2
	exit "$status"
fi
