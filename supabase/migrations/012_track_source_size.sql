-- Size in bytes of the file as the uploader picked it, before the site compressed it.
-- Used to recognise the same file when it is picked again.
alter table public.tracks add column if not exists source_size bigint;
