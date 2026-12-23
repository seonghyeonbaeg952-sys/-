-- Isolated PostgreSQL fixture only. All records and test settings roll back.
begin;
set local statement_timeout = '20s';
set local plpgsql.check_asserts = on;

insert into public.join_info(id, title, is_visible)
values ('0c0de000-0000-4000-8000-000000000060', 'QA required answers', true);

do $$
declare
  writer constant regprocedure := 'cms_intake_private.submit_join_application_v3(uuid,uuid,text,date,text,text,text,text[],text,boolean,text,text,text,text,jsonb,jsonb)'::regprocedure;
  photo constant jsonb := '{"media_type":"image/png","base64":"iVBORw0KGgoAAAANSUhEUgAAAB4AAAAoCAIAAABmcd1FAAAAKElEQVR4nO3MMQ0AAAwDoPo33anosQQEkM5ErVar1Wq1Wq1Wq9V9Xx+qjQLDZ78qAQAAAABJRU5ErkJggg=="}';
begin
  assert not has_function_privilege('anon', writer, 'execute');
  assert not has_function_privilege('authenticated', writer, 'execute');
  perform set_config('qa.join_photo', photo::text, true);
  -- Simulate an existing v3 receipt with no additional answers or recommendation.
  assert cms_intake_private.submit_join_application_v3(
    '0c0de000-0000-4000-8000-000000000061', '0c0de000-0000-4000-8000-000000000060',
    'QA prior', '2009-01-01', '01000000011', '01000000002', 'QA school', array['alto'],
    'QA', true, 'university', '1', null, 'female', photo, null);
end $$;

set local role anon;
do $$
declare
  guide constant uuid := '0c0de000-0000-4000-8000-000000000060';
  prior constant uuid := '0c0de000-0000-4000-8000-000000000061';
  request constant uuid := '0c0de000-0000-4000-8000-000000000062';
  no_letter constant uuid := '0c0de000-0000-4000-8000-000000000063';
  photo constant jsonb := current_setting('qa.join_photo')::jsonb;
  pdf constant jsonb := jsonb_build_object('media_type', 'application/pdf',
    'base64', encode(convert_to(E'%PDF-1.4\n%%EOF\n', 'UTF8'), 'base64'));
  required_answers constant jsonb := '{
    "telephone":"01000000002","address":"QA","email":"fixture@example.invalid","parentOccupation":"QA",
    "elementary":"QA","middle":"QA","high":"QA","awards":"QA","experience":"QA","vision":"QA",
    "applicantSignature":"QA","guardianSignature":"QA"
  }';
  fields constant jsonb := required_answers || '{
    "recommendedName":"QA","recommendationSchool":"QA",
    "recommendationGrade":"1","recommendationClass":"A","recommendationReason":"QA",
    "recommendationDate":"2026-01-01","recommender":"QA"
  }';
  birthday constant date := ((clock_timestamp() at time zone 'Asia/Seoul')::date - interval '14 years')::date;
  missing constant text := '추가 작성 항목 중 필수 항목을 모두 입력해 주세요.';
  invalid_fields constant text := '추가 작성 항목의 내용을 확인해 주세요.';
  retired constant text := '최신 입단지원서를 열고 필수 항목을 모두 작성해 주세요.';
  consent_required constant text := '종교 정보 수집 및 이용에 별도로 동의해 주세요.';
  religion_required constant text := '종교를 입력해 주세요.';
  invalid_religion constant text := '종교 항목과 별도 동의 내용을 확인해 주세요.';
  changed constant text := '같은 제출 요청의 내용이 변경되었습니다. 새 요청으로 다시 제출해 주세요.';
  answer_key text;
  sample record;
begin
  assert public.submit_join_application_v3(prior, guide, 'QA prior', '2009-01-01',
    '01000000011', '01000000002', 'QA school', array['alto'], 'QA', true, 'university', '1', null, 'female', photo, null);
  assert public.submit_join_application_v4(prior, guide, 'QA prior', '2009-01-01',
    '01000000011', '01000000002', 'QA school', array['alto'], 'QA', true, 'university', '1', null, 'female', photo, null, null);
  assert public.submit_join_application_v5(prior, guide, 'QA prior', '2009-01-01',
    '01000000011', '01000000002', 'QA school', array['alto'], 'QA', true, 'university', '1', null, 'female', photo, null, null);
  assert public.submit_join_application_v5(prior, guide, 'QA prior', '2009-01-01',
    '01000000011', '01000000002', 'QA school', array['alto'], 'QA', true, 'university', '1', null, 'female', photo, null, null, null, false),
    'An accepted receipt without a religious answer could not be retried';

  begin
    perform public.submit_join_application_v2(gen_random_uuid(), guide, 'QA', birthday, '01000000001',
      '01000000002', 'QA school', array['alto'], 'QA', true);
    raise exception 'A new v2 submission was accepted';
  exception when sqlstate '22023' then
    if sqlerrm <> '지원자 사진을 첨부해 주세요.' then raise; end if;
  end;
  begin
    perform public.submit_join_application_v3(gen_random_uuid(), guide, 'QA', birthday, '01000000001',
      '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female', photo, pdf);
    raise exception 'A new v3 submission was accepted';
  exception when sqlstate '22023' then
    if sqlerrm <> retired then raise; end if;
  end;
  begin
    perform public.submit_join_application_v4(gen_random_uuid(), guide, 'QA', birthday, '01000000001',
      '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female', photo, pdf, fields);
    raise exception 'A new v4 submission was accepted';
  exception when sqlstate '22023' then
    if sqlerrm <> retired then raise; end if;
  end;

  assert (select count(*) from jsonb_object_keys(required_answers)) = 12;
  for answer_key in select jsonb_object_keys(required_answers) loop
    begin
      perform public.submit_join_application_v5(gen_random_uuid(), guide, 'QA', birthday, '01000000001',
        '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female',
        photo, pdf, fields - answer_key, 'QA', true);
      raise exception 'Missing answer accepted: %', answer_key;
    exception when sqlstate '22023' then
      if sqlerrm <> missing then raise; end if;
    end;
  end loop;

  for sample in select * from (values
    (null::jsonb, photo, pdf, 'Music', missing),
    (fields || '{"high":"   "}', photo, pdf, 'Music', missing),
    (fields || '{"awards":null}', photo, pdf, 'Music', missing),
    (fields, photo, pdf, E' \t ', '대학생은 학과를 입력해 주세요.'),
    (fields, photo, pdf, null, '대학생은 학과를 입력해 주세요.'),
    (fields, null, pdf, 'Music', '지원자 사진을 첨부해 주세요.'),
    (required_answers || '{"recommendationDate":"2026-02-30"}', photo, null, 'Music', invalid_fields),
    (required_answers || jsonb_build_object('recommender', repeat('A', 101)), photo, null, 'Music', invalid_fields),
    (required_answers, photo, photo, 'Music', '추천서는 3MB 이하의 PDF 파일을 선택해 주세요.'),
    (required_answers, photo, '{"media_type":"application/pdf","base64":"bm90LWEtcGRm"}'::jsonb, 'Music',
      '추천서는 3MB 이하의 PDF 파일을 선택해 주세요.')
  ) as cases(answers, portrait, letter, department, expected) loop
    begin
      perform public.submit_join_application_v5(gen_random_uuid(), guide, 'QA', birthday, '01000000001',
        '01000000002', 'QA school', array['alto'], 'QA', true, 'university', '1', sample.department,
        'female', sample.portrait, sample.letter, sample.answers, 'QA', true);
      raise exception 'Incomplete application accepted';
    exception when sqlstate '22023' then
      if sqlerrm <> sample.expected then raise; end if;
    end;
  end loop;

  begin
    perform public.submit_join_application_v5(gen_random_uuid(), guide, 'QA', birthday, '01000000001',
      '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female', photo, pdf, fields);
    raise exception 'An application missing the consent parameters was accepted';
  exception when sqlstate '22023' then
    if sqlerrm <> consent_required then raise; end if;
  end;
  for sample in select * from (values
    (birthday, null::text, null::boolean, consent_required),
    (birthday, null, false, consent_required),
    (birthday, 'QA', null, consent_required),
    (birthday, 'QA', false, consent_required),
    (birthday, null, true, religion_required),
    (birthday, E' \t\n ', true, religion_required),
    (birthday, repeat('가', 101), true, invalid_religion),
    (birthday + 1, 'QA', true, invalid_religion),
    (birthday + 1, null, false, invalid_religion),
    (birthday + 1, null, true, invalid_religion)
  ) as cases(birth, answer, agreed, expected) loop
    begin
      perform public.submit_join_application_v5(gen_random_uuid(), guide, 'QA', sample.birth, '01000000001',
        '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female',
        photo, pdf, fields, sample.answer, sample.agreed);
      raise exception 'Invalid age or consent accepted';
    exception when sqlstate '22023' then
      if sqlerrm <> sample.expected then raise; end if;
    end;
  end loop;

  -- The seven paper recommendation answers and the PDF are independently optional.
  assert public.submit_join_application_v5(no_letter, guide, 'QA no letter', birthday, '01000000005',
    '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female',
    photo, null, required_answers, 'QA', true);
  assert public.submit_join_application_v5(no_letter, guide, 'QA no letter', birthday, '01000000005',
    '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female',
    photo, 'null'::jsonb, required_answers || '{"recommender":"  ","recommendationReason":null}', 'QA', true);
  for sample in select * from (values
    (required_answers, pdf),
    (required_answers || '{"recommender":"Changed"}', null::jsonb)
  ) as cases(answers, letter) loop
    begin
      perform public.submit_join_application_v5(no_letter, guide, 'QA no letter', birthday, '01000000005',
        '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female',
        photo, sample.letter, sample.answers, 'QA', true);
      raise exception 'A retry added a recommendation to an accepted submission';
    exception when sqlstate '22023' then
      if sqlerrm <> changed then raise; end if;
    end;
  end loop;

  assert public.submit_join_application_v5(request, guide, 'QA', birthday, '01000000001',
    '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female', photo, pdf, fields, ' QA ', true);
  assert public.submit_join_application_v5(request, guide, 'QA', birthday, '01000000001',
    '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female', photo, pdf, fields, 'QA', true);
  for sample in select * from (values
    (fields || '{"awards":"Changed"}', 'QA'), (fields, 'Changed')
  ) as cases(answers, answer) loop
    begin
      perform public.submit_join_application_v5(request, guide, 'QA', birthday, '01000000001',
        '01000000002', 'QA school', array['alto'], 'QA', true, 'high', '1', null, 'female',
        photo, pdf, sample.answers, sample.answer, true);
      raise exception 'Changed retry accepted';
    exception when sqlstate '22023' then
      if sqlerrm <> changed then raise; end if;
    end;
  end loop;
  assert public.submit_join_application_v5(gen_random_uuid(), guide, 'QA minor', birthday + 1, '01000000003',
    '01000000002', 'QA school', array['alto'], 'QA', true, 'middle', '1', null, 'female',
    photo, 'null'::jsonb, required_answers || '{"recommendationReason":"QA reason"}', null, null);
  assert public.submit_join_application_v5(gen_random_uuid(), guide, 'QA student', '2001-01-01', '01000000004',
    '01000000002', 'QA school', array['alto'], 'QA', true, 'university', '1', 'Music', 'female',
    photo, pdf, required_answers || '{"englishName":"QA","hanjaName":"QA"}', repeat('가', 100), true);
end $$;

reset role;
do $$
declare
  guide constant uuid := '0c0de000-0000-4000-8000-000000000060';
begin
  assert (select count(*) from public.join_applications where join_info_id = guide) = 5;
  assert (select count(*) from public.join_applications a join cms_intake_private.receipts r
    on r.request_id = a.submission_id and r.kind = 'join' where a.join_info_id = guide) = 5;
  assert (select count(*) from public.join_applications a join cms_intake_private.join_application_attachments f
    on f.application_id = a.id where a.join_info_id = guide) = 7;
  assert (select a.recommendation_file_path is null and (select count(*) from jsonb_object_keys(a.paper_fields)) = 12
    from public.join_applications a where a.submission_id = '0c0de000-0000-4000-8000-000000000063');
  assert (select a.recommendation_file_path is null and a.paper_fields->>'recommendationReason' = 'QA reason'
    from public.join_applications a where a.join_info_id = guide and a.applicant_name = 'QA minor');
  assert (select array_agg(a.applicant_name order by a.applicant_name) = array['QA', 'QA student']
    from public.join_applications a join cms_intake_private.join_application_attachments f
    on f.application_id = a.id where a.join_info_id = guide and f.kind = 'recommendation');
  assert (select count(*) from public.join_applications a join cms_intake_private.join_application_religion r
    on r.application_id = a.id where a.join_info_id = guide) = 3;
  assert not exists (select from public.join_applications a join cms_intake_private.join_application_religion r
    on r.application_id = a.id where a.join_info_id = guide and a.applicant_name in ('QA minor', 'QA prior'));
  assert (select r.religion = 'QA' and r.expires_at = a.created_at + interval '2160 hours'
    from public.join_applications a join cms_intake_private.join_application_religion r on r.application_id = a.id
    where a.submission_id = '0c0de000-0000-4000-8000-000000000062');
  assert (select paper_fields is null from public.join_applications
    where submission_id = '0c0de000-0000-4000-8000-000000000061');
  assert not exists (select from public.join_applications where join_info_id = guide and paper_fields ? 'religion');
end $$;

rollback;
