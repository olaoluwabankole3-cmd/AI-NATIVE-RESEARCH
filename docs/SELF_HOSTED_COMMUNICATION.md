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

## Personal calls — opt-in test only

The native personal transport reuses the existing voice_calls invitation table, incoming alert, answer/decline RPC, history, heartbeat and block trigger. The new migration adds media_transport (default LEGACY) and a service-only start RPC with the same ordered per-user locks, rate limits and busy checks as legacy. Apply only to an authorized development Supabase project after reviewing the migration. No production migration applied by this PR.
Set CONVERGE_SELF_HOSTED_PERSONAL_CALLS=true in the local server environment alongside CONVERGE_SELF_HOSTED_MEDIA=true and the verified LiveKit configuration. Existing NEXT_PUBLIC_CONVERGE_CALLS_ENABLED=true is also required for messaging controls and incoming alerts. Leave both new media flags off in production.
Use two separate approved test accounts with an accepted direct conversation. Start voice or video from messages, answer from the existing incoming alert or call screen, then each clicks Connect call and explicitly enables the microphone/camera. The personal room is unique to the invitation, capped at two, and tokens only allow microphone for audio or microphone/camera for video; no screen share, recording, or data channel. Ending attempts to delete the provider room. Failed cleanup must be treated as unverified.
Test pending/ignored requests, blocks in either direction, third-party call IDs, expired invitation, simultaneous legacy/native starts, audio-only grants, ring cancellation, answer/decline, call history, disconnect and failed server cleanup. No audible ringtone or closed-tab push notifications added; ringing state and existing open-tab incoming alerts are reused.
Security limitations: token expiry does not evict existing connections; membership/block polling is cooperative and room deletion is best effort. Need server-enforced revocation, durable room cleanup, request quotas, live network and device tests before production. This media path is transport-encrypted, not end-to-end encrypted. No runtime SDK installation or real media acceptance verified here.

## Conference moderation (staged)

Apply the moderation migration only to the authorized development database. Community owners start new sessions; approved members join an active session. Owners alone may mute an existing microphone track, remove a participant from the current session, or end it for everyone. Remote unmute is never performed. Mute is temporary; a participant may unmute. Removal excludes new join credentials for that session. Session room IDs change between conferences. The database records a 30-minute deadline from session creation; ten participants maximum; joining credentials are valid for at most 60 seconds.

Self-hosted LiveKit does not invalidate cached or refreshed tokens on removal. Immediate irreversible revocation is NOT provided. Keep room.auto_create=false and test it on the actual server. A removed participant may reconnect using an old valid token before reconciliation. Token expiration does not end a connected session. Run the reconciliation worker independently of browser activity:
- Set CONVERGE_MEDIA_SWEEP_SECRET to a randomly generated secret of at least 32 characters in both server and worker environment. Never put it in browser variables or logs.
- Set CONVERGE_MEDIA_SWEEP_URL on worker to the application URL plus /api/internal/native-conference-sweep (HTTPS; loopback HTTP permitted for local test).
- Start node infra/media/conference-sweep.mjs on a supervised process, restart on failures, monitor non-200 responses. The worker sleeps 10 seconds after each request; processing and outages extend enforcement latency.
- Sweep marks expired sessions ended, deletes closed rooms with durable retry markers, and reconciles current members/exclusions against connected participant identities. Acknowledgement occurs after a 15-minute grace and a successful deletion request. Unexpected identities, room API failures, long-lived cached tokens, concurrent requests, server configuration errors and worker outages require real acceptance testing. This is not a hard real-time limit or a production-scale scheduler. Prototype supports at most 50 open sessions; backlog requires operator intervention.

Test owner vs member privileges, failed provider actions, stale tokens, kicked user reconnect, owner ends during join, ban/removal, expiry with no browser polling, scheduler outage/restart, new session isolation, and media cleanup. No production migration, worker deployment or real media test performed by this change. Personal-call revocation and delegated moderator roles are still follow-up.
