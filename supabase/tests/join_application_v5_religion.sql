-- Isolated PostgreSQL verification. No real application is submitted or retained.
begin;
set local statement_timeout = '15s';

insert into public.join_info(id, title, is_visible)
values ('0c0de000-0000-4000-8000-000000000050', 'QA separate consent', true);

set local role anon;
do $$
declare
  guide uuid := '0c0de000-0000-4000-8000-000000000050';
  request uuid := '0c0de000-0000-4000-8000-000000000051';
  photo jsonb := '{"media_type":"image/png","base64":"iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAAKElEQVR4nO3MMQ0AAAwDoPo33anosQQEkM5ErVar1Wq1Wq1Wq9V9Xx+qjQLDZ78qAQAAAABJRU5ErkJggg=="}';
  now_seoul date := (clock_timestamp() at time zone 'Asia/Seoul')::date;
  test_case record;
begin
  assert public.submit_join_application_v5(request, guide, 'QA consented', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null, null, ' QA affiliation ', true);
  assert public.submit_join_application_v5(request, guide, 'QA consented', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null, null, 'QA affiliation', true), 'A normalized retry changed the receipt';
  begin
    perform public.submit_join_application_v5(request, guide, 'QA consented', '2009-03-01',
      '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
      'high', '2학년', null, 'female', photo, null, null, 'Changed fixture', true);
    raise exception 'A changed religion answer was accepted on a retry';
  exception when sqlstate '22023' then
    if sqlerrm <> '같은 제출 요청의 내용이 변경되었습니다. 새 요청으로 다시 제출해 주세요.' then raise; end if;
  end;
  assert public.submit_join_application_v5('0c0de000-0000-4000-8000-000000000052', guide, 'QA optional blank',
    (now_seoul - interval '13 years')::date, '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'middle', '2학년', null, 'female', photo, null, null), 'Optional religion incorrectly blocks an under-14 base receipt';

  for test_case in select * from (values
    ('2009-03-01'::date, 'QA affiliation', false),
    ((now_seoul - interval '14 years' + interval '1 day')::date, 'QA affiliation', true),
    ('2009-03-01'::date, repeat('가', 101), true)
  ) as cases(birth, answer, agreed) loop
    begin
      perform public.submit_join_application_v5(gen_random_uuid(), guide, 'QA rejected consent', test_case.birth,
        '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
        'middle', '2학년', null, 'female', photo, null, null, test_case.answer, test_case.agreed);
      raise exception 'Invalid age, consent, or religion length was accepted';
    exception when sqlstate '22023' then
      if sqlerrm <> '종교 항목과 별도 동의 내용을 확인해 주세요.' then raise; end if;
    end;
  end loop;

  assert not has_function_privilege(current_user, 'public.get_join_application_religion(uuid)', 'EXECUTE');
end $$;

reset role;
do $$
declare
  administrator uuid;
  saved record;
begin
  assert (select count(*) from public.join_applications where join_info_id = '0c0de000-0000-4000-8000-000000000050') = 2;
  assert not exists (select from public.join_applications where join_info_id = '0c0de000-0000-4000-8000-000000000050'
    and coalesce(paper_fields ? 'religion', false));
  assert not has_table_privilege('authenticated', 'cms_intake_private.join_application_religion', 'SELECT');
  assert not has_function_privilege('authenticated', 'cms_intake_private.purge_expired_join_application_religion()', 'EXECUTE');
  select a.id, a.created_at, r.consented_at, r.expires_at into strict saved
    from public.join_applications a join cms_intake_private.join_application_religion r on r.application_id = a.id
    where a.submission_id = '0c0de000-0000-4000-8000-000000000051';
  assert saved.consented_at = saved.created_at and saved.expires_at = saved.created_at + interval '2160 hours';
  assert (select count(*) from cms_intake_private.receipts where kind = 'join' and request_id = '0c0de000-0000-4000-8000-000000000051') = 1;
  perform set_config('cms.qa.religion_application_id', saved.id::text, true);
  select id into administrator from public.profiles where role = 'admin' order by id limit 1;
  if administrator is null then raise exception 'An isolated administrator is required for this rollback-only test.'; end if;
  perform set_config('cms.qa.religion_admin_id', administrator::text, true);
end $$;

set local role authenticated;
do $$
declare
  id uuid := current_setting('cms.qa.religion_application_id')::uuid;
begin
  perform set_config('request.jwt.claim.sub', '0c0de000-0000-4000-8000-000000000059', true);
  perform set_config('request.jwt.claims', '{"sub":"0c0de000-0000-4000-8000-000000000059","role":"authenticated"}', true);
  begin
    perform public.get_join_application_religion(id);
    raise exception 'A signed-in non-admin could retrieve religion';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('cms.qa.religion_admin_id'), true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('cms.qa.religion_admin_id'),'role','authenticated')::text, true);
  assert public.get_join_application_religion(id) = 'QA affiliation';
end $$;

reset role;
update public.join_applications set created_at = created_at - interval '2161 hours'
  where id = current_setting('cms.qa.religion_application_id')::uuid;
update cms_intake_private.join_application_religion
  set consented_at = consented_at - interval '2161 hours', expires_at = expires_at - interval '2161 hours'
  where application_id = current_setting('cms.qa.religion_application_id')::uuid;

set local role authenticated;
do $$ begin
  assert public.get_join_application_religion(current_setting('cms.qa.religion_application_id')::uuid) is null,
    'Religion remains accessible after its retention deadline';
end $$;

reset role;
do $$ begin
  assert cms_intake_private.purge_expired_join_application_religion() >= 1;
end $$;

set local role anon;
do $$
declare
  photo jsonb := '{"media_type":"image/png","base64":"iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAAKElEQVR4nO3MMQ0AAAwDoPo33anosQQEkM5ErVar1Wq1Wq1Wq9V9Xx+qjQLDZ78qAQAAAABJRU5ErkJggg=="}';
begin
  assert public.submit_join_application_v5('0c0de000-0000-4000-8000-000000000051', '0c0de000-0000-4000-8000-000000000050',
    'QA consented', '2009-03-01', '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null, null, 'QA affiliation', true);
end $$;

reset role;
do $$ begin
  assert not exists (select from cms_intake_private.join_application_religion
    where application_id = current_setting('cms.qa.religion_application_id')::uuid), 'A retry restored the expired answer';
  assert (select count(*) from cms_intake_private.receipts where kind = 'join' and request_id = '0c0de000-0000-4000-8000-000000000051') = 1;
end $$;

rollback;
