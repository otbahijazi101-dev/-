-- Anonymous play counter and admin pinning for tracks.
alter table public.tracks add column if not exists play_count bigint not null default 0;
alter table public.tracks add column if not exists pinned_at timestamptz;

-- Uploaders can edit their own rows, so these two fields are kept for the server only.
create or replace function public.protect_track_admin_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.play_count := 0;
      new.pinned_at := null;
    else
      new.play_count := old.play_count;
      new.pinned_at := old.pinned_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_track_admin_fields on public.tracks;
create trigger protect_track_admin_fields
before insert or update on public.tracks
for each row execute function public.protect_track_admin_fields();

-- Adds one play to a published track. Called by the server after a listener has heard part of it.
create or replace function public.count_play(track uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tracks set play_count = play_count + 1 where id = track and status = 'published';
$$;

revoke all on function public.count_play(uuid) from public, anon, authenticated;
grant execute on function public.count_play(uuid) to service_role;
revoke all on function public.protect_track_admin_fields() from public, anon, authenticated;
