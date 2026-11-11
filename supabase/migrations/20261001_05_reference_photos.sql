-- Allow teacher-owned JPEG, PNG, and WebP photos through the existing private
-- upload reservation. Actual image bytes are checked in the extraction route.
create or replace function public.reserve_reference_upload(p_filename text, p_mime text, p_size integer)
returns table(id uuid, storage_path text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_id uuid := gen_random_uuid(); v_ext text;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  v_ext := lower(split_part(p_filename, '.', array_length(string_to_array(p_filename, '.'), 1)));
  if v_ext not in ('pdf','docx','txt','hwpx','jpg','jpeg','png','webp')
     or p_size < 1 or p_size > 20971520
     or (v_ext in ('jpg','jpeg','png','webp') and p_size > 8388608)
     or length(p_filename) > 180 then
    raise exception 'invalid reference file';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reference:' || v_uid::text, 0));
  if (select count(*) from public.reference_documents where user_id = v_uid) >= 30 then
    raise exception 'reference quota exceeded';
  end if;
  insert into public.reference_documents(id, user_id, filename, mime, size, storage_path)
  values (v_id, v_uid, p_filename, p_mime, p_size, v_uid::text || '/' || v_id::text || '.' || v_ext);
  return query select v_id, v_uid::text || '/' || v_id::text || '.' || v_ext;
end; $$;
revoke all on function public.reserve_reference_upload(text,text,integer) from public, anon;
grant execute on function public.reserve_reference_upload(text,text,integer) to authenticated;
