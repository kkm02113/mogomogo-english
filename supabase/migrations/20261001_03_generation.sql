create table public.generation_usage (
  day date primary key,
  attempts integer not null check (attempts > 0)
);
alter table public.generation_usage enable row level security;
revoke all on public.generation_usage from anon, authenticated;

create function public.reserve_generation_attempt(p_limit integer)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_attempts integer;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_limit < 1 or p_limit > 100 then raise exception 'invalid limit'; end if;
  insert into public.generation_usage(day, attempts)
  values ((now() at time zone 'Asia/Seoul')::date, 1)
  on conflict (day) do update set attempts = public.generation_usage.attempts + 1
    where public.generation_usage.attempts < p_limit
  returning attempts into v_attempts;
  if v_attempts is null then raise exception 'daily generation quota exceeded'; end if;
  return true;
end; $$;
revoke all on function public.reserve_generation_attempt(integer) from public, anon;
grant execute on function public.reserve_generation_attempt(integer) to authenticated;
