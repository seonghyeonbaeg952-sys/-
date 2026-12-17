-- Run after the public-copy column migration. No content rows are read or changed.
do $$
declare col text;
begin
  if not exists (select 1 from pg_class where oid = 'public.site_texts'::regclass
    and relrowsecurity and relforcerowsecurity) then
    raise exception 'Public copy requires forced row-level security';
  end if;
  foreach col in array array['id', 'key', 'value', 'default_value', 'is_active', 'sort_order', 'updated_at'] loop
    if not has_column_privilege('anon', 'public.site_texts', col, 'SELECT') then
      raise exception 'Missing public copy field %', col;
    end if;
  end loop;
  foreach col in array array['updated_by', 'label', 'description', 'group_name', 'page', 'section',
    'input_type', 'value_type', 'created_at'] loop
    if has_column_privilege('anon', 'public.site_texts', col, 'SELECT') then
      raise exception 'Unexpected metadata permission on %', col;
    end if;
  end loop;
end $$;
