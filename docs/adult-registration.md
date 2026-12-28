# Adult registration

New users start at /sign-up. No invitation is required. The server checks a
calendar date against the 18th birthday in UTC and requires explicit acceptance.
This relies on the person's declaration. Google confirms an email address,
not a birth date. Never log the submitted body or save the birth date.

## Release order

1. Apply 20261228141644 to install the private table and service-only issuer.
2. Deploy the signup form and registration endpoint together. Verify on the
   canonical domain that both methods reject underage dates and accept the
   18th birthday. The server needs its existing Supabase admin credentials.
3. Apply 20261228142249 to enforce the check before inserts on auth.users.
   This also covers admin-created accounts and other providers. No existing
   user needs a new receipt to sign in. Community approvals remain separate.
4. Run scripts/verify-adult-registration.sql where Auth and profiles are
   installed. It rolls back its synthetic users. For a full Google test,
   choose a previously unused Google address matching the form within five
   minutes. Existing Google accounts only exercise login.

## Troubleshooting and recovery

The private check is single use. Expired rows are ignored immediately and
pruned on the next successful check. Google checks match the verified email
and provider within this window, independent of browser. Email also requires
a random ticket. Auth may copy an already consumed ticket back into identity
and user metadata. It cannot grant access. Only the server-controlled app
metadata records the declaration time and terms version.

If registration fails, check the server response, service role grants,
provider, email match and expiration. Keep the compatible signup page in
place while the trigger is enabled. An older client cannot create accounts.

For disaster recovery, restore existing Auth records before installing the
insert trigger. Recreate private.registration_checks empty with its index,
RLS and grants from the first migration if omitted from the backup. Restore
the functions and trigger after loading users. Do not restore pending checks.
Repeat the rollback-only test and verify an existing login in isolation.
