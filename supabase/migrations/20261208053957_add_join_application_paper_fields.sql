begin;
set local lock_timeout = '4s';

alter table public.join_applications
  add column paper_fields jsonb,
  add constraint join_application_paper_fields_object_check
    check (paper_fields is null or jsonb_typeof(paper_fields) = 'object') not valid;

comment on column public.join_applications.paper_fields is
  'Optional applicant-supplied paper form answers. Uses the same administrator-only read policy as the main application.';

create function cms_intake_private.normalize_join_application_paper_fields(p_fields jsonb)
returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  allowed constant jsonb := '{
    "hanjaName":100,"englishName":100,"telephone":30,"address":250,"email":254,
    "parentOccupation":120,"elementary":200,"middle":200,"high":200,"awards":3000,
    "experience":5000,"vision":5000,"applicantSignature":100,"guardianSignature":100,
    "recommendedName":100,"recommendationSchool":200,"recommendationGrade":15,
    "recommendationClass":15,"recommendationReason":5000,"recommendationDate":10,"recommender":100
  }';
  invalid_fields constant text := '추가 작성 항목의 내용을 확인해 주세요.';
  normalized jsonb := '{}'::jsonb;
  entry record;
  answer text;
  max_length integer;
begin
  if p_fields is null or p_fields = 'null'::jsonb then return null; end if;
  if jsonb_typeof(p_fields) <> 'object' or octet_length(p_fields::text) > 98304 then
    raise exception using errcode = '22023', message = invalid_fields;
  end if;

  for entry in select key, value from jsonb_each(p_fields) loop
    max_length := (allowed ->> entry.key)::integer;
    if max_length is null then
      raise exception using errcode = '22023', message = invalid_fields;
    end if;
    if entry.value = 'null'::jsonb then continue; end if;
    if jsonb_typeof(entry.value) <> 'string' then
      raise exception using errcode = '22023', message = invalid_fields;
    end if;

    answer := regexp_replace(entry.value #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if answer = '' then continue; end if;
    if cms_intake_private.text_ok(to_jsonb(answer), max_length, true) is not true
      or (entry.key = 'email' and (octet_length(answer) > 254
        or answer !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
      or (entry.key = 'recommendationDate' and cms_intake_private.date_ok(to_jsonb(answer)) is not true) then
      raise exception using errcode = '22023', message = invalid_fields;
    end if;
    normalized := normalized || jsonb_build_object(entry.key, answer);
  end loop;

  return nullif(normalized, '{}'::jsonb);
end $$;

create function public.submit_join_application_v4(
  p_submission_id uuid, p_join_info_id uuid, p_applicant_name text, p_birth_date date,
  p_applicant_phone text, p_guardian_phone text, p_school text, p_desired_parts text[],
  p_motivation text, p_privacy_agreed boolean, p_school_level text, p_grade text,
  p_department text, p_gender text, p_photo jsonb, p_recommendation jsonb, p_paper_fields jsonb
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  normalized_fields jsonb := cms_intake_private.normalize_join_application_paper_fields(p_paper_fields);
  prior_fields jsonb;
  was_accepted boolean;
  accepted boolean;
begin
  -- v3 takes the same transaction lock. Comparing answers here prevents a
  -- concurrent retry from changing the supplement of an accepted application.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_submission_id::text, 0));
  select a.paper_fields into prior_fields from public.join_applications a where a.submission_id = p_submission_id;
  was_accepted := found;
  if was_accepted and prior_fields is distinct from normalized_fields then
    raise exception using errcode = '22023', message = '같은 제출 요청의 내용이 변경되었습니다. 새 요청으로 다시 제출해 주세요.';
  end if;

  -- Keep the row at form_version = 3 for existing readers. v3 owns the
  -- recruitment check, attachment writes, quota, and acceptance trigger.
  accepted := public.submit_join_application_v3(p_submission_id, p_join_info_id, p_applicant_name, p_birth_date,
    p_applicant_phone, p_guardian_phone, p_school, p_desired_parts, p_motivation, p_privacy_agreed,
    p_school_level, p_grade, p_department, p_gender, p_photo, p_recommendation);
  if accepted and not was_accepted and normalized_fields is not null then
    update public.join_applications set paper_fields = normalized_fields where submission_id = p_submission_id;
  end if;
  return accepted;
end $$;

revoke all on function cms_intake_private.normalize_join_application_paper_fields(jsonb) from public, anon, authenticated;
revoke all on function public.submit_join_application_v4(uuid, uuid, text, date, text, text, text, text[], text, boolean, text, text, text, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.submit_join_application_v4(uuid, uuid, text, date, text, text, text, text[], text, boolean, text, text, text, text, jsonb, jsonb, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
