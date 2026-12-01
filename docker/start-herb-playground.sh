#!/usr/bin/env bash
set -euo pipefail

EXTRA_ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --host|--port)
      shift 2
      ;;
    --host=*|--port=*)
      shift
      ;;
    *)
      EXTRA_ARGS+=("$1")
      shift
      ;;
  esac
done

PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup TERM INT EXIT

HOSTNAME=127.0.0.1 \
PORT="${PLAYGROUND_PORT:-3042}" \
TYPESAFE_API_URL="${TYPESAFE_API_URL:-https://herb.ericlewis.ai/v1/systemone}" \
TYPESAFE_MODEL="${TYPESAFE_MODEL:-herb-latest}" \
TYPESAFE_DISABLE_RATE_LIMIT="${TYPESAFE_DISABLE_RATE_LIMIT:-1}" \
HERB_DISABLE_LOCAL_BROWSER="${HERB_DISABLE_LOCAL_BROWSER:-1}" \
  node /opt/playground/server.js &
PIDS+=($!)

nginx -g 'daemon off;' &
PIDS+=($!)

/usr/local/bin/herb-serve-bin \
  --host 127.0.0.1 \
  --port "${HERB_INTERNAL_PORT:-8001}" \
  "${EXTRA_ARGS[@]}" &
PIDS+=($!)

wait -n "${PIDS[@]}"
STATUS=$?
cleanup
exit "$STATUS"
