-- W2: canonical v2 saves, 300 exams per owner, preserve reference grade.
-- Apply manually in staging before production; no existing row is rewritten.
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
  if jsonb_typeof(p_data) is distinct from 'object'
    or p_data->'schemaVersion' is distinct from '2'::jsonb
    or p_data->>'id' is distinct from p_id::text then
    raise exception 'invalid exam';
  end if;
  if jsonb_typeof(p_data->'questions') is distinct from 'array' then
    raise exception 'invalid questions';
  end if;
  if jsonb_array_length(p_data->'questions') < 1 or jsonb_array_length(p_data->'questions') > 60 then
    raise exception 'invalid questions';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));
  select user_id into v_owner from public.exams where id = p_id for update;
  if v_owner is not null and v_owner <> v_uid then
    raise exception 'exam id belongs to another user';
  end if;
  if v_owner is null and (select count(*) from public.exams where user_id = v_uid) >= 300 then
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

create or replace function public.approve_reference_document(p_id uuid, p_paragraphs jsonb, p_types text[])
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_item jsonb;
  v_ordinal integer := 0;
  v_total integer := 0;
  v_text text;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if jsonb_typeof(p_paragraphs) <> 'array' or jsonb_array_length(p_paragraphs) < 1 or jsonb_array_length(p_paragraphs) > 200 then
    raise exception 'invalid paragraphs';
  end if;
  if not p_types <@ array['order','grammar','topic','content','bracket','writing']::text[] then
    raise exception 'invalid types';
  end if;

  select status into v_status from public.reference_documents
  where id = p_id and user_id = v_uid for update;
  if not found or v_status not in ('extracted','approved') then
    raise exception 'reference not found or not extracted';
  end if;

  delete from public.reference_chunks where document_id = p_id and user_id = v_uid;
  for v_item in select value from jsonb_array_elements(p_paragraphs) loop
    v_text := trim(v_item->>'text');
    if length(v_text) < 10 or length(v_text) > 10000 then raise exception 'invalid paragraph'; end if;
    v_total := v_total + length(v_text);
    if v_total > 200000 then raise exception 'reference text too long'; end if;
    insert into public.reference_chunks(document_id,user_id,ordinal,page_number,text)
    values(p_id,v_uid,v_ordinal,nullif(v_item->>'page','')::integer,v_text);
    v_ordinal := v_ordinal + 1;
  end loop;
  update public.reference_documents set status='approved', question_types=p_types, updated_at=now()
  where id=p_id and user_id=v_uid;
  return true;
end; $$;

revoke all on function public.approve_reference_document(uuid,jsonb,text[]) from public, anon;
grant execute on function public.approve_reference_document(uuid,jsonb,text[]) to authenticated;
