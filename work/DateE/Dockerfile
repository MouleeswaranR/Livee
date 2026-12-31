# Multi-stage Render Free Docker build for DateE's Nakama runtime.
# Build context MUST be work/DateE. Keep secrets in Render's secret file (/etc/secrets/nakama.yml).

FROM node:24.12.0-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.json ./
RUN npm ci

COPY infra/build.mjs ./infra/build.mjs
COPY shared ./shared
COPY server ./server

RUN node infra/build.mjs && test -s .local/modules/index.js

FROM registry.heroiclabs.com/heroiclabs/nakama:3.34.0
COPY --from=builder /app/.local/modules/index.js /nakama/data/modules/index.js
COPY infra/render-start.sh /nakama/render-start.sh
RUN chmod +x /nakama/render-start.sh && test -s /etc/ssl/certs/ca-certificates.crt

ENV NAKAMA_TELEMETRY=0
ENV PORT=7350
ENV DATEE_MODE=pilot

EXPOSE 7350
ENTRYPOINT ["/bin/sh", "/nakama/render-start.sh"]
