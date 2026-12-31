#!/bin/sh
set -eu

CONFIG="${NAKAMA_CONFIG_PATH:-/etc/secrets/nakama.yml}"
if [ ! -s "$CONFIG" ]; then
  echo "Missing Nakama configuration secret file at $CONFIG" >&2
  exit 1
fi

MODE="${DATEE_MODE:-pilot}"
PORT_NUM="${PORT:-7350}"

/nakama/nakama migrate up --config "$CONFIG"

COMMON_ARGS="--config $CONFIG --socket.address 0.0.0.0 --socket.port $PORT_NUM --console.address 127.0.0.1 --session.token_expiry_sec 3600 --session.refresh_token_expiry_sec 86400 --runtime.env DATEE_MODE=$MODE"

if [ -n "${DATEE_ALLOW_SELF_SIGNUP:-}" ]; then
  COMMON_ARGS="$COMMON_ARGS --runtime.env DATEE_ALLOW_SELF_SIGNUP=$DATEE_ALLOW_SELF_SIGNUP"
fi

if [ -n "${DATEE_ALLOWED_ORIGIN:-}" ] && [ -n "${DATEE_WEBHOOK_SECRET:-}" ]; then
  # shellcheck disable=SC2086
  exec /nakama/nakama $COMMON_ARGS --runtime.env "DATEE_ALLOWED_ORIGIN=$DATEE_ALLOWED_ORIGIN" --runtime.env "DATEE_WEBHOOK_SECRET=$DATEE_WEBHOOK_SECRET"
elif [ -n "${DATEE_ALLOWED_ORIGIN:-}" ]; then
  # shellcheck disable=SC2086
  exec /nakama/nakama $COMMON_ARGS --runtime.env "DATEE_ALLOWED_ORIGIN=$DATEE_ALLOWED_ORIGIN"
else
  # shellcheck disable=SC2086
  exec /nakama/nakama $COMMON_ARGS
fi
