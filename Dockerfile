# syntax=docker/dockerfile:1
# The Terrarium hub in one container (GĐ6d). Only what `node hub/server.js` reads at run time goes in:
# hub/, lib/, web/, the two office pages, the logo, and the backup tool. No npm install: the hub has no packages.
# Build:  docker build -t terrarium-hub .
# Run:    deploy/compose.yml with `make deploy` (deploy/README.md, "Docker on kham-server").
FROM node:24.23.0-bookworm-slim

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

# The database lives on a volume owned by the unprivileged `node` user (uid 1000) of the base image.
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4318

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.HUB_PORT||4318)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

CMD ["node", "hub/server.js"]
