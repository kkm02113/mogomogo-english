create table public.reference_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null,
  mime text not null,
  size integer not null check (size between 1 and 20971520),
  storage_path text not null unique,
  grade integer check (grade between 1 and 3),
  question_types text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','extracted','approved','deleting','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reference_documents_owner_idx on public.reference_documents(user_id, created_at desc);
alter table public.reference_documents enable row level security;
revoke all on public.reference_documents from anon;
grant select on public.reference_documents to authenticated;
create policy "reference_documents_own_select" on public.reference_documents for select to authenticated using (auth.uid() = user_id);

create table public.reference_chunks (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.reference_documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  ordinal integer not null check (ordinal >= 0),
  page_number integer check (page_number > 0),
  text text not null check (length(text) between 1 and 10000),
  search_vector tsvector generated always as (to_tsvector('english'::regconfig, text)) stored,
  unique(document_id, ordinal)
);
create index reference_chunks_search_idx on public.reference_chunks using gin(search_vector);
create index reference_chunks_owner_idx on public.reference_chunks(user_id, document_id);
alter table public.reference_chunks enable row level security;
revoke all on public.reference_chunks from anon;
grant select on public.reference_chunks to authenticated;
create policy "reference_chunks_own_select" on public.reference_chunks for select to authenticated using (auth.uid() = user_id);

insert into storage.buckets(id, name, public, file_size_limit)
values ('teacher-references', 'teacher-references', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

create policy "reference_storage_insert" on storage.objects for insert to authenticated
with check (bucket_id = 'teacher-references' and exists (
  select 1 from public.reference_documents d
  where d.storage_path = name and d.user_id = auth.uid() and d.status = 'pending'
));
create policy "reference_storage_select" on storage.objects for select to authenticated
using (bucket_id = 'teacher-references' and exists (
  select 1 from public.reference_documents d where d.storage_path = name and d.user_id = auth.uid()
));
create policy "reference_storage_delete" on storage.objects for delete to authenticated
using (bucket_id = 'teacher-references' and exists (
  select 1 from public.reference_documents d where d.storage_path = name and d.user_id = auth.uid()
));

create function public.reserve_reference_upload(p_filename text, p_mime text, p_size integer)
returns table(id uuid, storage_path text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_id uuid := gen_random_uuid(); v_ext text;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  v_ext := lower(split_part(p_filename, '.', array_length(string_to_array(p_filename, '.'), 1)));
  if v_ext not in ('pdf','docx','txt','hwpx') or p_size < 1 or p_size > 20971520 or length(p_filename) > 180 then
    raise exception 'invalid reference file';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reference:' || v_uid::text, 0));
  if (select count(*) from public.reference_documents where user_id = v_uid and status <> 'failed') >= 30 then
    raise exception 'reference quota exceeded';
  end if;
  insert into public.reference_documents(id, user_id, filename, mime, size, storage_path)
  values (v_id, v_uid, p_filename, p_mime, p_size, v_uid::text || '/' || v_id::text || '.' || v_ext);
  return query select v_id, v_uid::text || '/' || v_id::text || '.' || v_ext;
end; $$;
revoke all on function public.reserve_reference_upload(text,text,integer) from public, anon;
grant execute on function public.reserve_reference_upload(text,text,integer) to authenticated;

create function public.approve_reference_document(p_id uuid, p_paragraphs jsonb, p_types text[])
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_item jsonb; v_ordinal integer := 0; v_total integer := 0; v_text text;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if not exists(select 1 from public.reference_documents where id=p_id and user_id=v_uid and status in ('extracted','approved')) then
    raise exception 'reference not found or not extracted';
  end if;
  if jsonb_typeof(p_paragraphs) <> 'array' or jsonb_array_length(p_paragraphs) < 1 or jsonb_array_length(p_paragraphs) > 200 then
    raise exception 'invalid paragraphs';
  end if;
  if not p_types <@ array['order','grammar','topic','content','bracket','writing']::text[] then raise exception 'invalid types'; end if;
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

create function public.mark_reference_deleting(p_id uuid)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_path text;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  select storage_path into v_path from public.reference_documents where id=p_id and user_id=v_uid for update;
  if v_path is null then raise exception 'reference not found'; end if;
  delete from public.reference_chunks where document_id=p_id and user_id=v_uid;
  update public.reference_documents set status='deleting', updated_at=now() where id=p_id and user_id=v_uid;
  return v_path;
end; $$;
revoke all on function public.mark_reference_deleting(uuid) from public, anon;
grant execute on function public.mark_reference_deleting(uuid) to authenticated;

create function public.search_reference_chunks(p_query text, p_types text[], p_limit integer default 5)
returns table(document_id uuid, filename text, page_number integer, text text)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.document_id, d.filename, c.page_number, c.text
  from public.reference_chunks c join public.reference_documents d on d.id=c.document_id
  where auth.uid() is not null and c.user_id=auth.uid() and d.user_id=auth.uid()
    and d.status='approved' and (cardinality(p_types)=0 or d.question_types && p_types or cardinality(d.question_types)=0)
    and c.search_vector @@ websearch_to_tsquery('english', left(p_query, 500))
  order by ts_rank(c.search_vector, websearch_to_tsquery('english', left(p_query, 500))) desc, d.created_at desc
  limit least(greatest(p_limit,0),5);
$$;
revoke all on function public.search_reference_chunks(text,text[],integer) from public, anon;
grant execute on function public.search_reference_chunks(text,text[],integer) to authenticated;
