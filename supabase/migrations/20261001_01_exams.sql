create table if not exists public.exams (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exams_owner_updated_idx on public.exams (user_id, updated_at desc);
alter table public.exams enable row level security;
revoke all on public.exams from anon;
grant select, insert, update, delete on public.exams to authenticated;

create policy "exams_select_own" on public.exams for select to authenticated using (auth.uid() = user_id);
create policy "exams_insert_own" on public.exams for insert to authenticated with check (auth.uid() = user_id);
create policy "exams_update_own" on public.exams for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "exams_delete_own" on public.exams for delete to authenticated using (auth.uid() = user_id);
