create or replace function public.save_exam(p_id uuid, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));
  select user_id into v_owner from public.exams where id = p_id for update;
  if v_owner is not null and v_owner <> v_uid then
    raise exception 'exam id belongs to another user';
  end if;
  if v_owner is null and (select count(*) from public.exams where user_id = v_uid) >= 30 then
    raise exception 'exam quota exceeded';
  end if;
  insert into public.exams (id, user_id, data) values (p_id, v_uid, p_data)
  on conflict (id) do update set data = excluded.data, updated_at = now()
  where public.exams.user_id = v_uid;
  if not found then raise exception 'exam id belongs to another user'; end if;
  return true;
end;
$$;

revoke all on function public.save_exam(uuid, jsonb) from public, anon;
grant execute on function public.save_exam(uuid, jsonb) to authenticated;
