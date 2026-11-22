-- Keep persisted layout keys aligned with the strict application schema.
alter table public.layout_profiles
  add constraint layout_profiles_no_empty_key check (not (profile ? ''));
