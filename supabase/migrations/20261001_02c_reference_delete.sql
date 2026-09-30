create function public.finalize_reference_deletion(p_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  delete from public.reference_documents where id=p_id and user_id=auth.uid() and status='deleting';
  return found;
end; $$;
revoke all on function public.finalize_reference_deletion(uuid) from public, anon;
grant execute on function public.finalize_reference_deletion(uuid) to authenticated;
