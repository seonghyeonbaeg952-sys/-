-- Empty, disposable PostgreSQL fixture only. Never run against production.
begin;
set local statement_timeout = '20s';
set local plpgsql.check_asserts = on;
set local time zone 'UTC';

do $$
declare
  purge constant regprocedure := 'cms_intake_private.purge_expired_join_applications()'::regprocedure;
  guide constant uuid := gen_random_uuid();
  archived constant uuid := gen_random_uuid();
  pending constant uuid := gen_random_uuid();
  protected constant uuid := gen_random_uuid();
  recent constant uuid := gen_random_uuid();
  seoul_now constant timestamp := statement_timestamp() at time zone 'Asia/Seoul';
  cutoff constant timestamp := seoul_now - interval '1 year';
  -- On February 29 there is no corresponding timestamp in the previous year.
  next_valid constant timestamp := case when cutoff + interval '1 year' < seoul_now
    then date_trunc('day', cutoff) + interval '1 day' else cutoff end;
  photo constant jsonb := '{"media_type":"image/png","base64":"iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAAKElEQVR4nO3MMQ0AAAwDoPo33anosQQEkM5ErVar1Wq1Wq1Wq9V9Xx+qjQLDZ78qAQAAAABJRU5ErkJggg=="}';
  pdf constant jsonb := jsonb_build_object('media_type', 'application/pdf',
    'base64', encode(convert_to(E'%PDF-1.4\n%%EOF\n', 'UTF8'), 'base64'));
  sample record;
begin
  if exists (select from public.join_applications)
    or exists (select from cms_intake_private.receipts) then
    raise exception 'Retention tests require an empty disposable intake database';
  end if;
  assert not has_function_privilege('anon', purge, 'execute');
  assert not has_function_privilege('authenticated', purge, 'execute');
  assert not has_function_privilege('service_role', purge, 'execute');

  insert into public.join_info(id, title, is_visible) values (guide, 'QA retention', true);
  for sample in select * from (values
    (archived, cutoff - interval '5 minutes', 'done', true),
    (pending, cutoff - interval '2 days', 'new', false),
    (protected, next_valid + interval '5 minutes', 'done', true),
    (recent, seoul_now - interval '1 day', 'new', false)
  ) as fixtures(request_id, received, review_status, filed) loop
    assert cms_intake_private.submit_join_application_v3(
      sample.request_id, guide, 'QA retention', '2009-01-01', '01000000011', '01000000002',
      'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female', photo, pdf);
    update public.join_applications set created_at = sample.received at time zone 'Asia/Seoul',
      status = sample.review_status, is_archived = sample.filed
      where submission_id = sample.request_id;
  end loop;
  assert (select count(*) from cms_intake_private.join_application_attachments) = 8;
  assert (select count(*) from cms_intake_private.receipts where kind = 'join') = 4;

  -- Different intake forms can share the same request UUID.
  insert into cms_intake_private.receipts(kind, request_id, payload_hash, contact_hash, accepted_at)
    select kind, archived, 'qa'::bytea, 'qa'::bytea, statement_timestamp() - interval '2 years'
    from (values ('contact'), ('pledge')) as other(kind);
  insert into cms_intake_private.join_application_religion(application_id, religion, consented_at, expires_at)
    select id, 'QA', created_at, created_at + interval '2160 hours' from public.join_applications;

  assert cms_intake_private.purge_expired_join_applications() = 2;
  assert cms_intake_private.purge_expired_join_applications() = 0, 'Repeated purge must be idempotent';
  assert (select count(*) from public.join_applications) = 2;
  assert (select count(*) from public.join_applications where submission_id in (protected, recent)) = 2;
  assert (select count(*) from cms_intake_private.join_application_attachments) = 4;
  assert (select count(*) from cms_intake_private.join_application_attachments f
    join public.join_applications a on a.id = f.application_id where a.submission_id in (protected, recent)) = 4;
  assert not exists (select from cms_intake_private.receipts where kind = 'join' and request_id in (archived, pending));
  assert (select count(*) from cms_intake_private.receipts where kind = 'join' and request_id in (protected, recent)) = 2;
  assert (select count(*) from cms_intake_private.receipts where kind in ('contact', 'pledge') and request_id = archived) = 2;

  -- The independent 90-day purge must still remove just the expired answer.
  assert (select count(*) from cms_intake_private.join_application_religion) = 2;
  assert cms_intake_private.purge_expired_join_application_religion() = 1;
  assert (select a.submission_id = recent from cms_intake_private.join_application_religion r
    join public.join_applications a on a.id = r.application_id);
  assert (select count(*) from public.join_applications) = 2;
  assert (select count(*) from cms_intake_private.join_application_attachments) = 4;
end $$;

rollback;
