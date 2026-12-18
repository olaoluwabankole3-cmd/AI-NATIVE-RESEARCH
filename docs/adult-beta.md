# Adult beta release checklist

The review build uses NEXT_PUBLIC_BETA_PREVIEW=demo and dummy Supabase credentials at build and runtime. Never promote it. It simulates decisions without signing in, writing consent or issuing invitations.

Before activation

1. Confirm operator, country, address, privacy and support contact. Review actual processors, retention, legal bases and rights with counsel. Update the revision in lib/beta.ts and the SQL together.
2. Review supabase/beta/invite-only.sql and test on a disposable Supabase staging project. Check existing hooks, roles, policies and grants first. The script changes auth triggers and PostgREST settings. Do not run it as a routine production migration.
3. In staging only, issue a one-use 14-day invitation as an administrator with `insert into beta_private.invitations(email) values (lower(trim('reader@example.test')));`. Send instructions separately. Community links cannot authorize new accounts.
4. Build fresh with demo disabled and staging credentials. Verify returning members without invitations, email and Google signup, confirmation, duplicate and expired invitations, decline, current and stale terms, recovery and account deletion. Test direct Data API, storage, realtime and RPC access with denied and accepted sessions. Check existing integrations and rollback before release.
5. Obtain approval before any live changes. Existing accounts keep membership but must confirm adulthood and accept the new terms. This is self-attestation.

Run node --test tests/*.test.mjs. With @electric-sql/pglite available locally run node scripts/beta-access-db.mjs for an isolated database simulation. It does not exercise hosted Auth or PostgREST.
