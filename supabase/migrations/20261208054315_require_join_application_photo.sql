begin;
set local lock_timeout = '4s';

create function cms_intake_private.require_join_application_photo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '22023', message = '지원자 사진을 첨부해 주세요.';
end;
$$;

revoke all on function cms_intake_private.require_join_application_photo() from public, anon, authenticated;

-- v2 cannot accept photo data. v3 sets its marker only after validating the
-- photo and inserts the private attachment in this same transaction.
create trigger join_application_photo_required
before insert on public.join_applications
for each row when (
  new.form_version = 2
  or (new.form_version = 3 and new.photo_file_path is distinct from 'join-intake-v3:photo')
)
execute function cms_intake_private.require_join_application_photo();

commit;
