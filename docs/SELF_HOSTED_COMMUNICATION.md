# Converge-owned communication infrastructure — Phase 1

This additive branch introduces an isolated LiveKit OSS foundation. Existing Cloudflare routes, TURN and production credentials are unchanged. The new token endpoint is disabled by default. No provider migration or paid resources are activated.

## Local server (Windows Docker Desktop, WSL2, macOS or Linux)

From the repository root:
1. Run `node infra/media/setup-local.mjs`. This generates random API credentials in ignored files, never in Git.
2. Run `docker compose -f infra/media/compose.yaml up -d`.
3. Add the generated variables from `infra/media/media.local.env` to your local application's .env.local without removing existing development settings. Use a separate development Supabase project/account, not production credentials.
4. Start Next.js locally with `npm run dev`. Do not set the flag in production. The ws:// URL is permitted only on local development.
5. An authenticated approved member can POST to /api/communities/{community-id}/self-hosted-call/token from the application's own origin. Use a signed-in browser console for local testing, not a public token generator. Never paste or log the returned token. The response contains serverUrl, participantToken, room and expiry.
6. Use a local LiveKit client (next implementation phase) or an approved local SDK harness to connect with this token. Test two distinct accounts, audio/video, screen share, nonmember rejection, disconnected rooms, and the participant cap. The API alone does not connect microphone/camera.
7. Stop with `docker compose -f infra/media/compose.yaml down`. Local config is retained and can be reused.

Loopback Docker port mappings and advertised loopback address intentionally restrict this prototype to same-machine testing. No public TURN service is started. The production example is not deployable unchanged: replace domain placeholders, install trusted certificates, use a private keys file, terminate HTTPS/WSS using a reverse proxy, and open only required media ports. Do not expose the plain API port publicly. Embedded TURN requires real DNS and TLS for restrictive networks. Vercel cannot host the persistent UDP media server.

## Security and current scope

- Community access is checked server-side with existing Supabase authorization, including bans; no public rooms or client-selected room identity.
- Five-minute signed join credentials restricted to one community and a stable user identity. The server creates rooms capped at ten participants; no client administrative grants or data messages.
- One active identity per account in a room. Rejoining may replace an older connection.
- Room idle expiry is not a maximum live call duration. Token expiry does not eject an already-connected participant. Before public release, add moderator end, participant revocation, server-side duration enforcement, abuse/rate limits, monitoring and cross-network TURN acceptance.
- No camera/microphone capture, recording or voice processing has been enabled by this branch. Client UI, private 1:1 migration, Kokoro TTS worker, local Whisper STT and AI agent media participation are follow-up phases.
- The included unit tests cover signing, configuration and mocked room-service behavior. They do not prove actual WebRTC connectivity.
- Official docs: https://docs.livekit.io/transport/self-hosting/ ; https://docs.livekit.io/frontends/reference/tokens-grants/ ; https://docs.livekit.io/reference/other/roomservice-api/
