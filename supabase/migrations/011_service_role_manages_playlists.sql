-- The admin pages manage the public lists through the server's service role.
grant select, insert, update, delete on public.playlists, public.playlist_items to service_role;
