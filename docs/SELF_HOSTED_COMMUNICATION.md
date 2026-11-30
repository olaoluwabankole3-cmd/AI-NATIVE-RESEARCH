# Converge-owned communication infrastructure — Phase 1

This additive branch introduces an isolated LiveKit OSS foundation. Existing Cloudflare routes, TURN and production credentials are unchanged. The new token endpoint is disabled by default. No provider migration or paid resources are activated.

## Local server (Windows Docker Desktop, WSL2, macOS or Linux)

From the repository root:
1. Run `node infra/media/setup-local.mjs`. This generates random API credentials in ignored files, never in Git.
2. Run `docker compose -f infra/media/compose.yaml up -d`.
3. Add the generated variables from `infra/media/media.local.env` to your local application's .env.local without removing existing development settings. Use a separate development Supabase project/account, not production credentials.
4. Start Next.js locally with `npm run dev`. Do not set the flag in production. The ws:// URL is permitted only on local development.
5. An authenticated approved member can POST to /api/communities/{community-id}/self-hosted-call/token from the application's own origin. Use a signed-in browser console for local testing, not a public token generator. Never paste or log the returned token. The response contains serverUrl, participantToken, room and expiry.
6. Run `node infra/media/install-client.mjs` with npm registry access. This installs the pinned 2.25.0 SDK in an ignored directory and copies its UMD bundle into public/vendor. Review the package and generated lockfile before using with real users. No runtime CDN. Start/restart Next after installing. Open an authorized community, select Native call (test), then Join conference. No microphone or camera is requested until explicitly enabled. Two tabs with different approved accounts can exercise the same local media server.
7. Stop with `docker compose -f infra/media/compose.yaml down`. Local config is retained and can be reused.

Loopback Docker port mappings and advertised loopback address intentionally restrict this prototype to same-machine testing. No public TURN service is started. The production example is not deployable unchanged: replace domain placeholders, install trusted certificates, use a private keys file, terminate HTTPS/WSS using a reverse proxy, and open only required media ports. Do not expose the plain API port publicly. Embedded TURN requires real DNS and TLS for restrictive networks. Vercel cannot host the persistent UDP media server.

## Security and current scope

- Community access is checked server-side with existing Supabase authorization, including bans; no public rooms or client-selected room identity.
- Five-minute signed join credentials restricted to one community and a stable user identity. The server creates rooms capped at ten participants; no client administrative grants or data messages.
- One active identity per account in a room. Rejoining may replace an older connection.
- Room idle expiry is not a maximum live call duration. Token expiry does not eject an already-connected participant. Before public release, add moderator end, participant revocation, server-side duration enforcement, abuse/rate limits, monitoring and cross-network TURN acceptance.
- Native conference client supports explicit mic/camera toggles, incoming audio, participant tiles and speaking indicators, separate screen-share stage (video only), device selection, roster, reconnection and teardown. No automatic camera/microphone capture, recording or voice processing. The periodic membership check is best effort, not server-side eviction. The media client has not been exercised against a running server. Private 1:1 migration, moderator termination, Kokoro TTS worker, local Whisper STT and AI agent media participation remain follow-up phases.
- The included unit tests cover signing, configuration and mocked room-service behavior. They do not prove actual WebRTC connectivity.
- Official docs: https://docs.livekit.io/transport/self-hosting/ ; https://docs.livekit.io/frontends/reference/tokens-grants/ ; https://docs.livekit.io/reference/other/roomservice-api/

## Native client acceptance
- Test join with media off, remote audio after browser autoplay permission, two-way video, mute/unmute, device switching, screen sharing and browser-native stop sharing, mobile layout, disconnect/rejoin, canceled joins and navigation cleanup.
- Ensure revoked membership disconnects on revalidation; server-side removal is still required for hostile clients. No production activation before real device tests.
- SDK is installed locally and excluded from Git; deployment packaging, reproducible transitive lockfile and SDK integration tests remain pending. No production Vercel feature flag set.
