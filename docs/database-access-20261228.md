# Converge database access review • 28 December 2026

## Evening check after adult registration went live

The active signup trigger now requires a registration check for each new user.
The social access test issues checks for three synthetic addresses inside the
rollback transaction. Run scripts/social-access-rollback-test.sql and
scripts/verify-adult-registration.sql separately as complete transactions.
Both passed. Profile row and summary visibility were checked as a guest,
another member and the owner. No synthetic accounts remained.

All 46 public tables had RLS enabled with 84 policies in total. The 14
public tables without policies and the new private.registration_checks
table use default denial for browser roles. Neither browser role owns
these tables or has RLS bypass. Neither may issue registration checks.
The 25 member grants and one guest grant below remain. These cover 25
distinct elevated functions, all with an empty search path. The guest
grant is for get_profile_social_summary. The regression tests cover the
social subset, not every possible call to all 25 functions.

Both storage buckets serve public images. The avatar and organization
asset policies restrict writes to the respective principal. Profile
visibility does not revoke an existing public image URL. Keep confidential
files out of these buckets.

## Earlier permissions migration

Production migration 20261228130323. Application base 62fe56e. The 28 original role grants cover 27 distinct functions. All have application callers. The public profile summary has two grants. All functions pin an empty search path. The same 28 execute grants remain, with two functions now running under the caller's own permissions. No new client permissions were granted.

## Decisions by workflow

| Functions | Decision and authorization boundary |
|---|---|
| get_profile_social_summary | Keep guest and member access for /u/[username]. Private summaries require the owner. Members-only summaries require sign-in. Guests see counts on public profiles. |
| block_user, unblock_user | Changed to SECURITY INVOKER. Existing user_blocks policies constrain writes to the actor. Foreign keys permit blocking a private account without reading its profile. |
| toggle_follow_user | Keep privileged writes because follows has participant-only SELECT. Reject new follows across a block or to a hidden profile. Preserve unfollow. |
| users_blocked | Pair must include the caller. Reads both directions for messaging and connections. |
| send_connection_request, respond_connection_request, remove_connection | Retain for participant changes. Sender creates or cancels, recipient accepts or declines, either can disconnect. Sending and accepting check blocks. |
| start_direct_conversation, respond_direct_message_request | Retain for pair creation and responses from the recipient. Check blocks and request state. |
| start_voice_call, start_video_call | Accepted conversation participants only. Video delegates to voice with block, busy and rate checks. |
| answer_voice_call, publish_voice_call_sdp, heartbeat_voice_call, finish_voice_call | Callee answers. Call participants negotiate by role and update their own heartbeat. Only participants can end calls. These are direct calls. |
| create_organization, request_organization_membership, leave_organization | Creator owns new organization. Members request their own access and can leave unless owner. |
| manage_organization_member | Requires active administrator or owner. Only owners can change administrator status. |
| review_community_join_request, moderate_community_member | Owner reviews pending requests with ban check. Moderator actions limited to regular members. Owners alone can unblock. |
| pending_topic_requests, private_topic_directory | Owner/moderator request list and member directory of restricted titles and own request status. Deliberate discovery of titles warrants product review for sensitive research. |
| request_topic_access, review_topic_access, set_topic_approval | Eligible community member requests for self, owner/moderator reviews, private community owner sets approval. Role helper excludes bans. |

## Separate table permissions

Removed TRUNCATE, TRIGGER and REFERENCES from anon and authenticated on 23 tables, 138 grants. No changes to SELECT, INSERT, UPDATE, DELETE, existing constraints, triggers or service-role privileges. No application dependency found. An unnecessary database privilege alone does not establish an externally reachable operation or historical abuse.

## Verification and limits

Transaction-only checks ran before and after migration with three random identities. No test accounts retained. Confirmed unchanged execution ACLs, RLS enabled across 46 public tables and zero effective browser-role grants for the three removed privileges. Site, signup, sign-in, communities, health and readiness returned HTTP 200. This was a code and permissions review across all 27 functions with behavior tests focused on social features. No full call, messaging, training or organization session was run in this pass.

Remaining advisor results include 25 signed-in and one guest elevated grants, 14 RLS tables without policies and disabled leaked-password protection. Keep private backend tables closed. Recheck permissions after new migrations. Review any future server-only replacements before withdrawing RPC access. If regression occurs, restore only affected functions from the pre-change definitions, retaining the table restrictions. Do not reapply this migration on the live database.
