-- Total seconds listeners have spent on each track. Anonymous: only the sum is kept.
alter table public.tracks add column if not exists listened_seconds bigint not null default 0;

-- Uploaders can edit their own rows, so the counters and the pin are kept for the server only.
create or replace function public.protect_track_admin_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.play_count := 0;
      new.listened_seconds := 0;
      new.pinned_at := null;
    else
      new.play_count := old.play_count;
      new.listened_seconds := old.listened_seconds;
      new.pinned_at := old.pinned_at;
    end if;
  end if;
  return new;
end;
$$;

-- Adds listening time to a published track. One report never counts for more than the track's own length.
create or replace function public.add_listening(track uuid, seconds integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tracks
  set listened_seconds = listened_seconds
    + least(greatest(seconds, 0)::bigint, coalesce(nullif(duration_seconds, 0), 1800)::bigint + 5)
  where id = track and status = 'published';
$$;

revoke all on function public.add_listening(uuid, integer) from public, anon, authenticated;
grant execute on function public.add_listening(uuid, integer) to service_role;
revoke all on function public.protect_track_admin_fields() from public, anon, authenticated;
