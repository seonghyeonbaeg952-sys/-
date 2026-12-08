-- Exercise the versioned public intake with synthetic data, then roll it all back.
begin;
set local statement_timeout = '15s';

insert into public.join_info(id, title, is_visible)
values ('0c0de000-0000-4000-8000-000000000040', 'QA supplementary fields', true);

set local role anon;
do $$
declare
  guide uuid := '0c0de000-0000-4000-8000-000000000040';
  request uuid := '0c0de000-0000-4000-8000-000000000041';
  legacy_request uuid := '0c0de000-0000-4000-8000-000000000042';
  photo jsonb := '{"media_type":"image/png","base64":"iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAAKElEQVR4nO3MMQ0AAAwDoPo33anosQQEkM5ErVar1Wq1Wq1Wq9V9Xx+qjQLDZ78qAQAAAABJRU5ErkJggg=="}';
  extras jsonb := '{"englishName":" QA Applicant ","email":" fixture@example.invalid ","vision":" ","recommendationDate":"2020-02-29"}';
  blank_request uuid := '0c0de000-0000-4000-8000-000000000043';
  invalid_fields jsonb;
begin
  assert public.submit_join_application_v4(request, guide, 'QA paper fields', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null, extras);
  assert public.submit_join_application_v4(request, guide, 'QA paper fields', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null,
    '{"englishName":"QA Applicant","email":"fixture@example.invalid","recommendationDate":"2020-02-29"}'),
    'An identical normalized retry was rejected';
  begin
    perform public.submit_join_application_v4(request, guide, 'QA paper fields', '2009-03-01',
      '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
      'high', '2학년', null, 'female', photo, null, extras || '{"englishName":"Changed"}');
    raise exception 'Changing paper fields on a previously accepted request was possible';
  exception when sqlstate '22023' then
    if sqlerrm <> '같은 제출 요청의 내용이 변경되었습니다. 새 요청으로 다시 제출해 주세요.' then raise; end if;
  end;
  assert public.submit_join_application_v3(request, guide, 'QA paper fields', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null), 'The v3 RPC no longer recognizes accepted base answers';
  assert public.submit_join_application_v3(legacy_request, guide, 'QA v3 caller', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null), 'A regular v3 submission stopped working';
  assert public.submit_join_application_v4(legacy_request, guide, 'QA v3 caller', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null, '{}'), 'An empty v4 retry of a v3 request was rejected';
  assert public.submit_join_application_v4(blank_request, guide, 'QA blank fields', '2009-03-01',
    '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
    'high', '2학년', null, 'female', photo, null, '{"vision":"  ","englishName":null}');

  foreach invalid_fields in array array[
    '{"religion":"fixture"}'::jsonb, '{"examNumber":"123"}', '{"date":"2020-02-29"}',
    '{"englishName":1}', '[]', '{"email":"missing-at"}', '{"recommendationDate":"2021-02-29"}',
    jsonb_build_object('hanjaName', repeat('한', 101))
  ] loop
    begin
      perform public.submit_join_application_v4(gen_random_uuid(), guide, 'QA invalid paper fields', '2009-03-01',
        '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
        'high', '2학년', null, 'female', photo, null, invalid_fields);
      raise exception 'Invalid supplementary data was accepted: %', invalid_fields;
    exception when sqlstate '22023' then
      if sqlerrm <> '추가 작성 항목의 내용을 확인해 주세요.' then raise; end if;
    end;
  end loop;
  begin
    perform public.submit_join_application_v4(gen_random_uuid(), guide, 'QA missing required photo', '2009-03-01',
      '01000000001', '01000000002', 'QA school', array['alto'], 'QA application', true,
      'high', '2학년', null, 'female', null, null, extras);
    raise exception 'The v4 RPC bypassed the required photo';
  exception when sqlstate '22023' then
    if sqlerrm <> '지원자 사진을 첨부해 주세요.' then raise; end if;
  end;
  assert not has_column_privilege(current_user, 'public.join_applications', 'paper_fields', 'SELECT');
end $$;

reset role;
do $$
declare
  saved public.join_applications%rowtype;
begin
  assert (select count(*) from public.join_applications where join_info_id = '0c0de000-0000-4000-8000-000000000040') = 3;
  select * into strict saved from public.join_applications where submission_id = '0c0de000-0000-4000-8000-000000000041';
  assert saved.form_version = 3 and saved.photo_file_path = 'join-intake-v3:photo';
  assert saved.recommendation_file_path is null;
  assert saved.paper_fields = '{"englishName":"QA Applicant","email":"fixture@example.invalid","recommendationDate":"2020-02-29"}'::jsonb;
  assert (select count(*) from cms_intake_private.join_application_attachments where application_id = saved.id) = 1;
  assert (select count(*) from cms_intake_private.receipts where kind = 'join' and request_id = saved.submission_id) = 1;
  assert not exists (select from public.join_applications where submission_id in (
    '0c0de000-0000-4000-8000-000000000042', '0c0de000-0000-4000-8000-000000000043'
  ) and paper_fields is not null), 'An empty supplement should be stored as null';
end $$;

rollback;
