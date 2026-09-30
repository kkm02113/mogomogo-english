-- Existing projects need this migration after the initial schema. Only the
-- quota-checked security-definer RPC may write exams.
revoke insert, update on public.exams from authenticated;
drop policy if exists "exams_insert_own" on public.exams;
drop policy if exists "exams_update_own" on public.exams;

-- Approval and deletion both lock the document row before touching chunks.
-- This prevents approval from restoring an already-deleting document.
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
  update public.reference_documents set status='approved', grade=2, question_types=p_types, updated_at=now()
  where id=p_id and user_id=v_uid;
  return true;
end; $$;

revoke all on function public.approve_reference_document(uuid,jsonb,text[]) from public, anon;
grant execute on function public.approve_reference_document(uuid,jsonb,text[]) to authenticated;
