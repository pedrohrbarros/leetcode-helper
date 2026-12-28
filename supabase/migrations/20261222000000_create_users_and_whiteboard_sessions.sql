create table public.users (
  id bigint primary key, -- GitHub user ID, which stays the same if the username changes
  username text not null,
  avatar_url text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

create table public.whiteboard_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id bigint not null references public.users (id) on delete cascade,
  question_slug text not null,
  question_title text not null, -- lets us list sessions without calling the LeetCode API
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index whiteboard_sessions_user_id_updated_at_idx
  on public.whiteboard_sessions (user_id, updated_at desc);

-- Only the backend, which uses the secret key, can access these tables.
alter table public.users enable row level security;
alter table public.whiteboard_sessions enable row level security;
revoke all on public.users, public.whiteboard_sessions from anon, authenticated;
grant select, insert, update, delete on public.users, public.whiteboard_sessions to service_role;
