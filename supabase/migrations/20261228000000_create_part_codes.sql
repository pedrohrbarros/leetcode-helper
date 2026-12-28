-- The code a user writes for one part (paragraph) of a session's question, once per language.
create table public.part_codes (
  session_id uuid not null references public.whiteboard_sessions (id) on delete cascade,
  part_index integer not null check (part_index >= 0), -- position of the part in the question
  language text not null, -- LeetCode's language slug, such as python3
  code text not null check (length(code) <= 50000),
  updated_at timestamptz not null default now(),
  primary key (session_id, part_index, language)
);

-- Only the backend, which uses the secret key, can access this table.
alter table public.part_codes enable row level security;
revoke all on public.part_codes from anon, authenticated;
grant select, insert, update, delete on public.part_codes to service_role;
