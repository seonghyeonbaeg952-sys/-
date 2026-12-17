-- Apply after clients have switched from select('*') to the explicit public projection.
-- This restricts the anonymous API only. The existing admin/RLS path is unchanged.
begin;

alter table public.site_texts enable row level security;
alter table public.site_texts force row level security;

revoke select on table public.site_texts from public, anon;
revoke select (updated_by, description, group_name, label, page, section, input_type, value_type, created_at)
  on table public.site_texts from public, anon;

-- updated_at is used as the secondary order key, even though the UI does not return it.
grant select (id, key, value, default_value, is_active, sort_order, updated_at)
  on table public.site_texts to anon;

do $$
begin
  if has_column_privilege('anon', 'public.site_texts', 'updated_by', 'SELECT') then
    raise exception 'Unexpected inherited access to site_texts metadata';
  end if;
end $$;

commit;
