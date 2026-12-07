# syntax=docker/dockerfile:1
# The Terrarium hub in one container (GĐ6d). Only what `node hub/server.js` reads at run time goes in:
# hub/, lib/, web/, the two office pages, the logo, and the backup tool. No npm install: the hub has no packages.
# Build:  docker build -t terrarium-hub .
# Run:    deploy/compose.yml with `make deploy` (deploy/README.md, "Docker on kham-server").
# Pinned by digest (multi-arch index of node:24.23.0-bookworm-slim, 2026-12-06): a re-pushed tag cannot change the
# build. Bump both together, monthly or on a Node security release (nodejs.org/en/blog/vulnerability).
FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f

ENV NODE_ENV=production \
    HUB_HOST=0.0.0.0 \
    HUB_PORT=4318 \
    HUB_DB=/data/hub.sqlite

WORKDIR /app
# VERSIO[N]: the deploy kit's VERSION file (commit, build time) when present; /version reads it.
COPY package.json VERSIO[N] LICENSE claude-office.html claude-assets.html ./
COPY assets/logo.png ./assets/logo.png
COPY hub ./hub
COPY lib ./lib
COPY web ./web
COPY tools/hub-backup.mjs ./tools/hub-backup.mjs

# Its own uid, 10001, which no host account has: the image's `node` user is uid 1000, which on most hosts is the
# first real user (on kham-server: kham, who has docker and sudo). The data folder on the host belongs to 10001.
RUN groupadd --system --gid 10001 hub && useradd --system --uid 10001 --gid 10001 --no-create-home \
      --home-dir /nonexistent --shell /usr/sbin/nologin hub \
 && mkdir -p /data && chown 10001:10001 /data
USER 10001:10001
VOLUME ["/data"]
EXPOSE 4318

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.HUB_PORT||4318)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "hub/server.js"]
