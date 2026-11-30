-- Development migration only. Hash binds approved PCM to the prepared turn; no audio stored.
alter table public.native_ai_turns add column audio_sha256 text check(audio_sha256 is null or audio_sha256 ~ '^[a-f0-9]{64}$');
alter table public.native_ai_turns add column media_claimed boolean not null default false;
