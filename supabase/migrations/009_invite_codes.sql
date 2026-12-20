create table if not exists public.invite_codes (
  code text primary key check (char_length(code) between 6 and 40),
  note text check (note is null or char_length(note) <= 120),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz
);

-- Only the server (service role) reads or changes invite codes.
alter table public.invite_codes enable row level security;
revoke all on public.invite_codes from anon, authenticated;
grant all on public.invite_codes to service_role;
