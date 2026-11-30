-- Only identifiers and revision fingerprint; never raw prompt or content.
alter table public.native_ai_turns add column grounding_selection jsonb, add column grounding_revision text;
alter table public.native_ai_turns add constraint native_ai_grounding_pair check ((grounding_selection is null and grounding_revision is null) or (grounding_selection is not null and grounding_revision ~ '^[a-f0-9]{64}$'));
