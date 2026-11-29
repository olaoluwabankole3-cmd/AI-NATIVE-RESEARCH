# Experimental call voice acceptance checklist

Native RealtimeKit Agent Participant WebSocket media publication is not supported according to Cloudflare's November 2026 documentation. This experiment uses a distinct browser Core SDK participant and a Web Audio synthetic track. It is not a continuous listener. It must not be advertised as production-ready until the test below passes.

## Configuration (do not enable in production before acceptance)
- Existing human RealtimeKit configuration remains unchanged.
- Create a distinct human-media preset in the same RealtimeKit app, restricted to joining and publishing audio only. No camera, screen sharing, recording, chat or moderator powers. Ensure it can join without a waiting-room approval and cannot receive/publish unnecessary media wherever the provider permits.
- Set server-only CLOUDFLARE_REALTIMEKIT_AI_VOICE_PRESET to that preset name. Existing GROQ_API_KEY or Converge_Groq_Api must be valid for Orpheus TTS. Provider fees may apply.
- Set CONVERGE_EXPERIMENTAL_CALL_AI=true only on a controlled authenticated test environment.
- Training requires existing owner tutor opt-in and at least one covered module.

## Two-browser acceptance
1. Use two distinct authorized accounts, with owner in Chrome desktop. Start and join the call, then invite the second account. Confirm ordinary audio still works.
2. Notify all participants about synthetic voice and external AI processing. Enter non-confidential typed question. For Training select a covered module; Research selects a platform specialist.
3. Prepare and inspect proposed speech. Click Invite AI and speak to room. Check for a separate labeled AI participant tile and that BOTH humans actually hear the same synthetic clip. Verify owner microphone is unchanged.
4. After clip, check participant removal, no audio track or extra SDK connection remaining, and the original call still functional.
5. Test Stop during connecting/speaking, navigation, expired room, full room, missing preset, provider failure, non-owner, revoked access and a second publish of same turn. Verify no orphan connection and correct billing. Provider token expiry alone does not guarantee eviction of an already connected participant.
6. Verify mobile behavior and duplicate SDK instance compatibility. If multiple clients interfere, stop this experiment; move voice bot to dedicated browser worker or a media transport with native speaking agents.
7. Do not enable continuous transcription, recording or automated responses until explicit participant consent and lifecycle controls are tested.

Limits: one prepared contribution per 90 seconds, up to eight per meeting, English TTS, maximum 25 seconds decoded audio. Typed prompts only. No prompts or audio stored by this feature; providers may retain data per their terms. Native full-duplex speech and reliable server-side bot eviction remain future work.
