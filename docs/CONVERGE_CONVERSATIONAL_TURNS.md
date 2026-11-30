# Converge conversational turn-taking — controlled local preview

This stage connects explicitly captured, reviewed speech from the Hearing Engine to a local reasoning service and the Kokoro Voice Engine. It does not publish a conference audio track, listen to other participants, or join as a separate media participant. Existing research specialists and training-tutor grounding are not yet wired into this path. The default response is a generic synthetic assistant; it has no tools, memory or evidence access and may be inaccurate.

## Local development setup

Apply the staged native conference and native AI turn migrations to an authorized development database only. Configure and run the self-hosted media, hearing and voice workers as described in their respective docs. Install a local Ollama-compatible reasoning runtime on a machine you control, download a suitable locally runnable instruct model (for example qwen2.5:1.5b) before offline testing, and restrict access to loopback or a private authenticated TLS ingress. Configure the runtime for local-only operation, deny outbound network during inference, and verify the chosen model's license and hardware requirements. No Ollama cloud model or external reasoning API is required. The runtime and weights are not installed by this pull request.

Set server-only variables in local .env.local:
- CONVERGE_NATIVE_AI_TURNS=true
- CONVERGE_REASONING_URL=http://127.0.0.1:11434 (local only; HTTPS required in production)
- CONVERGE_REASONING_MODEL=your installed local model tag
- CONVERGE_REASONING_SECRET=at least 32 random characters. The application sends a bearer header; bare local Ollama does not enforce bearer authentication. For any remote deployment, enforce this secret at an authenticated private proxy; do not expose Ollama's raw API.
- Existing CONVERGE_LOCAL_HEARING, CONVERGE_LOCAL_VOICE and media settings remain required.

Open a native conference as owner, grant consent to record your own microphone, review a transcript, choose a synthetic voice, confirm the question and request a response. Review the answer before playing it locally. Human active-speaker events disable playback while another human is speaking and stop the current preview when speech begins. Stop AI cancels local playback immediately and requests server cancellation. Changing or discarding the reviewed question invalidates the pending turn. Browser autoplay policy can still block playback. Use headphones; the current local audio preview could be picked up acoustically by an open microphone.

## State and security

PREPARING -> READY -> PLAYING -> FINISHED; CANCELLED, FAILED, EXPIRED are terminal. An atomic per-session reservation restricts concurrent turns, maximum eight reservations per session and at least 30 seconds between reservations. Initial lease is bounded at 110 seconds or the conference deadline, readiness at 45 seconds, playback at 35 seconds. API state transitions use conditional updates scoped to owner, session and turn. Cancellation during preparation sets a durable cancel flag; an inference already in progress may continue until completion/timeout. Cancellation before reservation, lost network requests and worker timeouts may leave a lease until expiry. Expired rows are released on subsequent reservation; no scheduled turn sweeper installed. Session validity and owner access are checked before/after local reasoning and speech generation. No raw audio, question or answer stored in database; transient content is processed in memory by configured local services. The turn table stores only state/identity/timing metadata. Remote runtime logging and retention must be verified separately. No conference recording, cloud reasoning fallback or automatic submission. Human-speaking detection is advisory and browser-side; it does not guarantee global floor arbitration.

## Acceptance

Test migration/privileges in development, simultaneous reservations, cancellation before/during inference, stale/expired play attempts, room end, owner access revoked, network interruption, transcript edits, active-speaker interruption, autoplay restrictions, response length, CPU latency and memory. Run real model inference and verify all local services work with outbound network disabled after installation. No actual local reasoning/voice/hearing model execution or live audio acceptance performed in this implementation session. No production activation. Next stage: distinct AI media participant with explicit permission, server-controlled publish/stop and cross-device audibility; then grounded research/training integration.
