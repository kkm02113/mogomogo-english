create function public.cancel_reference_upload(p_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  delete from public.reference_documents where id=p_id and user_id=auth.uid() and status='pending';
  return found;
end; $$;
revoke all on function public.cancel_reference_upload(uuid) from public, anon;
grant execute on function public.cancel_reference_upload(uuid) to authenticated;

create function public.set_reference_extraction_status(p_id uuid, p_status text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_status not in ('extracted','failed') then raise exception 'invalid status'; end if;
  update public.reference_documents set status=p_status, updated_at=now()
  where id=p_id and user_id=auth.uid() and status in ('pending','failed','extracted');
  return found;
end; $$;
revoke all on function public.set_reference_extraction_status(uuid,text) from public, anon;
grant execute on function public.set_reference_extraction_status(uuid,text) to authenticated;
