#!/usr/bin/env bash
set -euo pipefail
# Dedicated disposable Linux runner only. Never use production credentials.
test ! -e infra/media/media.local.env
test ! -e infra/media/livekit.local.yaml
test ! -e infra/testing/media-fixture.json
node infra/media/setup-local.mjs
export CONVERGE_AI_MEDIA_SECRET="$(python -c 'import secrets;print(secrets.token_hex(32))')"
export CONVERGE_LIVEKIT_URL=ws://127.0.0.1:7880
NAME="converge-test-${GITHUB_RUN_ID:-$$}"
WORKER_PID=""
cleanup() {
  if [[ -n "$WORKER_PID" ]]; then kill "$WORKER_PID" 2>/dev/null || true; fi
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  rm -f infra/testing/media-fixture.json infra/media/media.local.env infra/media/livekit.local.yaml
}
trap cleanup EXIT
# Both RTC clients share the runner's network. Advertise its routed IPv4
# address for ICE; signaling and worker requests still use loopback.
RTC_IP=$(ip -4 route get 192.0.2.1 | awk '{for (i=1; i<NF; i++) if ($i=="src") {print $(i+1); exit}}')
if [[ -z "$RTC_IP" || "$RTC_IP" == 127.* ]]; then
  echo "No non-loopback IPv4 address for the disposable RTC test" >&2
  exit 1
fi
docker run -d --name "$NAME" --network host -v "$PWD/infra/media/livekit.local.yaml:/etc/livekit.yaml:ro" livekit/livekit-server:v1.13.9 --config /etc/livekit.yaml --bind 127.0.0.1 --node-ip "$RTC_IP"
python infra/ai-media/worker.py &
WORKER_PID=$!
for i in $(seq 1 20); do
  if curl -s --max-time 1 -o /dev/null -w '%{http_code}' http://127.0.0.1:8767/turn/test | grep -q 401; then break; fi
  sleep 1
done
node --experimental-strip-types infra/testing/create-media-fixture.mjs
python infra/testing/media-smoke.py
