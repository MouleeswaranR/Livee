# Multi-stage Render Free Docker build for DateE's Nakama runtime.
# Build context MUST be work/DateE. Keep secrets in Render's secret file (/etc/secrets/nakama.yml).
# Downloads the official Nakama 3.34.0 release binary from GitHub (verified by SHA-256)
# to avoid HTTP 429 rate limits on registry.heroiclabs.com from shared CI/Render IPs.

FROM node:24.12.0-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.json ./
RUN npm ci

COPY infra/build.mjs ./infra/build.mjs
COPY shared ./shared
COPY server ./server

RUN node infra/build.mjs && test -s .local/modules/index.js

FROM public.ecr.aws/docker/library/debian:bookworm-slim
WORKDIR /nakama

ARG NAKAMA_VERSION=3.34.0
ARG NAKAMA_SHA256_AMD64=62719f356c49dda4813576f37c9921e54b81fa48164a99685fa0eea934462d81
ARG NAKAMA_SHA256_ARM64=ebc8f55ae911b0e4860e02da67fbf380a11420ce7b37b9be6785191f6d5786de

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl tzdata \
  && arch="$(dpkg --print-architecture)" \
  && case "$arch" in \
       amd64) sha="$NAKAMA_SHA256_AMD64" ;; \
       arm64) sha="$NAKAMA_SHA256_ARM64" ;; \
       *) echo "Unsupported architecture: $arch" >&2; exit 1 ;; \
     esac \
  && curl -fsSL "https://github.com/heroiclabs/nakama/releases/download/v${NAKAMA_VERSION}/nakama-${NAKAMA_VERSION}-linux-${arch}.tar.gz" -o /tmp/nakama.tar.gz \
  && echo "${sha}  /tmp/nakama.tar.gz" | sha256sum -c - \
  && mkdir -p /tmp/nakama-bin /nakama/data/modules \
  && tar -xzf /tmp/nakama.tar.gz -C /tmp/nakama-bin \
  && mv /tmp/nakama-bin/nakama /nakama/nakama \
  && chmod +x /nakama/nakama \
  && rm -rf /tmp/nakama.tar.gz /tmp/nakama-bin /var/lib/apt/lists/* \
  && /nakama/nakama --version \
  && test -s /etc/ssl/certs/ca-certificates.crt

COPY --from=builder /app/.local/modules/index.js /nakama/data/modules/index.js
COPY infra/render-start.sh /nakama/render-start.sh
RUN chmod +x /nakama/render-start.sh

ENV NAKAMA_TELEMETRY=0
ENV PORT=7350
ENV DATEE_MODE=pilot

EXPOSE 7350
ENTRYPOINT ["/bin/sh", "/nakama/render-start.sh"]
