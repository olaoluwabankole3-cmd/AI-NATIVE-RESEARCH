# Converge Voice Engine — local Kokoro speech service

Phase 1: local, CPU-based speech generation with six English synthetic voice presets. Kokoro-82M is Apache-2.0 licensed (https://huggingface.co/hexgrad/Kokoro-82M); Kokoro 0.9.4 and the CPU PyTorch release are explicitly selected. Full transitive lockfile, image digests, model revision pinning and dependency audit are still required before production. Model assets are downloaded during image build, then HF offline mode is enabled for inference. No external inference API, voice cloning, microphone capture, conference broadcast, or audio recording is used. The service needs CPU, RAM and storage; hosting may cost money.

## Local setup (no paid service required)

1. Install Docker and ensure sufficient local disk space for model and CPU libraries. Start the media service using the existing infra/media instructions.
2. Generate a random voice secret (for example: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"). Save it in ignored infra/voice/.env as CONVERGE_VOICE_SECRET. Never commit or share the secret.
3. Run from the repository root: docker compose -f infra/voice/compose.yaml --env-file infra/voice/.env up --build. Build requires Internet access for dependencies and model weights. The model warm-up creates all six preview clips at startup. The service binds to host loopback only; it is not a public API. CPU/memory limits are starting values, not benchmark results.
4. In local Next.js .env.local set CONVERGE_LOCAL_VOICE=true, CONVERGE_VOICE_URL=http://127.0.0.1:8765, CONVERGE_VOICE_SECRET to the same secret. Leave existing local media flags/configuration intact. For native conference access apply staged media migrations only in a development DB. Restart Next.js.
5. Open a community as its owner, enter the native conference, choose one of the six voices, request a fixed preview and play it. Other participants cannot hear this local preview.
6. Test the private service using a local authenticated client: GET /health, GET /preview/aria, POST /synthesize with JSON { "text":"A short research contribution.", "voice":"aria", "speed":1 }. Authorization is Bearer plus the local secret. Never expose the synthesis endpoint to arbitrary browser clients.
7. Worker tests: install NumPy locally and run python -m unittest discover -s infra/voice -p "test_*.py". These use fake audio, not real Kokoro inference. Run actual model tests by building the container and generating and listening to each voice; benchmark warm/cold time and RAM, and repeat with outbound networking blocked after model install.
8. Stop: docker compose -f infra/voice/compose.yaml down.

## Safety and deployment boundary

One inference at a time, at most eight dynamic generations per rolling minute per worker, 450 Unicode characters, 30-second PCM16 mono WAV at 24kHz, speed 0.85–1.15. Static previews are warmed and cached in RAM. No persistent prompt or speech files, no audio uploaded to third-party providers. The HTTP service uses shared-secret authentication, bounded request size and no request logging. Use private networking, trusted HTTPS ingress and proxy request/rate/concurrency limits for any remote environment. Never expose the raw Python server directly to the Internet. The Next.js browser route accepts voice IDs only and validates response format/size. Internal dynamic synthesis helper exists for future agent media integration. Role names are suggestions; no per-agent preferences persisted yet. Separate flag stays off in production.

## Acceptance

Verify real model installation, license/dependency review, voice output for all presets, offline operation, rate/concurrency failures, unauthorized access, timeout/restart, audio quality, CPU performance, and integration with actual conference tracks. The worker has not been deployed, Docker/model downloads were not exercised in this implementation session. No actual voice samples generated here. Next: local speech recognition and a consent-controlled media participant worker.
