alter table public.tracks add column if not exists artist text;

alter table public.tracks drop constraint if exists tracks_artist_length;
alter table public.tracks add constraint tracks_artist_length
  check (artist is null or char_length(artist) <= 120);
