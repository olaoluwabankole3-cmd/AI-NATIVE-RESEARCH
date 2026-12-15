# Converge pre-launch review · 15 December 2026

This branch is a draft. Keep it off production until the items below have an owner and a test result.

## Data and vendors

| Component | Purpose and data | Required checks |
| --- | --- | --- |
| Next.js, React, Vercel | Page delivery, request metadata, server logs | Limit logging and retention. Confirm infrastructure regions, domain analytics and subprocessors. |
| Supabase SSR, JS and Auth | Session cookies, verification state, email, account ID and shared work | Confirm retention, backups and transfer safeguards. Check avatar bucket access independently of profile visibility. |
| Google OAuth | Sign-in, identity and profile | Review scopes and age enforcement for new identities. |
| Cloudflare TURN and RealtimeKit | Relay, calls and participant identifiers | Check provider settings, recording, retention and call consent. |
| jsDelivr | RealtimeKit core 2.0.4 and UI 2.0.3 | Review licensing and integrity, consider vetted self-hosting. |
| Groq, Gemini, OpenAI, OpenRouter | Configurable model requests, discussion context, evidence, speech | Verify actual enabled providers, retention, rights, training options and international transfers before using sensitive material. |
| External avatars and covers | Network metadata to image hosts | Limit hosts, review uploads and require uploader rights. |
| Floating navigation | Optional position in local storage | Check opt-out and withdrawal across devices, keyboard and touch. |

No stock photo bundle, advertising SDK, billing integration, customer testimonials or promotional email sender was identified in the reviewed application source. This does not establish asset ownership, provider settings, compliance or licensing. Retain source and licence records for marks, external assets and future stock. Remove assets without documented permission. The sample conversation is illustrative.

## Launch blockers

- Confirm operator name, address, jurisdiction, public privacy and complaints contacts, registration details if applicable, review dates, lawful bases, retention schedule and transfer arrangements. Arrange local legal review. Provide an accessible contact for people without accounts.
- Verify guardian identity and authority independently, record the scope and date of consent, implement withdrawal and review age-appropriate settings. The request queue alone cannot issue child access. The age selector is a front-end declaration. Require an enforceable server-side registration check across direct Auth, OAuth and account recovery before admitting minors. Do not request children's documents in a general inbox.
- Test the database migration on staging with real policies, including signup triggers, data export, permissions, suppression, account removal and restoration procedures. Assign a reviewer to the restricted request queue and define response times. No automatic approval or deletion.
- Confirm data deletion for users unable to log in. Audit application logs, uploaded files, derived content and backups. Review whether private profile defaults affect communities and messaging.
- No promotional send path is enabled. Before launch of marketing configure a dedicated server secret, verify opt-in records and use promotionFooter immediately before sending. A null result means do not send. Never add marketing to password recovery or sign-in messages.
- Verify actual screens with keyboard, screen readers, 200% zoom, mobile keyboard, reduced motion, all focus states and WCAG contrast tools. No accessibility certification is implied.
- Before accepting payments, publish merchant identity, prices, currency, fees, taxes, billing intervals, cancellation and refund processing terms. Require separate informed acceptance.
