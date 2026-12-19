begin;
set local lock_timeout = '4s';

-- Keep the v5 signature and grants. Only new applications from age 14
-- require both consent and an answer. Prior refusals remain valid receipts.
create or replace function public.submit_join_application_v5(
  p_submission_id uuid, p_join_info_id uuid, p_applicant_name text, p_birth_date date,
  p_applicant_phone text, p_guardian_phone text, p_school text, p_desired_parts text[],
  p_motivation text, p_privacy_agreed boolean, p_school_level text, p_grade text,
  p_department text, p_gender text, p_photo jsonb, p_recommendation jsonb, p_paper_fields jsonb,
  p_religion text default null, p_religion_agreed boolean default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  required_fields constant text[] := array[
    'telephone', 'address', 'email', 'parentOccupation', 'elementary', 'middle', 'high',
    'awards', 'experience', 'vision', 'applicantSignature', 'guardianSignature',
    'recommendedName', 'recommendationSchool', 'recommendationGrade', 'recommendationClass',
    'recommendationReason', 'recommendationDate', 'recommender'
  ];
  retention constant interval := interval '2160 hours';
  consent_required constant text := '종교 정보 수집 및 이용에 별도로 동의해 주세요.';
  invalid_religion constant text := '종교 항목과 별도 동의 내용을 확인해 주세요.';
  normalized_religion text := nullif(regexp_replace(p_religion, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  normalized_fields jsonb;
  saved_id uuid;
  accepted_at timestamptz;
  prior_religion text;
  checked_at timestamptz;
begin
  if normalized_religion is not null and p_religion_agreed is distinct from true then
    raise exception using errcode = '22023', message = consent_required;
  end if;
  if normalized_religion is not null and cms_intake_private.text_ok(to_jsonb(normalized_religion), 100, true) is not true then
    raise exception using errcode = '22023', message = invalid_religion;
  end if;

  -- Replays use the original comparisons even for historical, incomplete
  -- receipts. An expired sensitive answer is never restored by a retry.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_submission_id::text, 0));
  select a.id, a.created_at into saved_id, accepted_at from public.join_applications a
    where a.submission_id = p_submission_id for share;
  if found then
    checked_at := clock_timestamp();
    if accepted_at + retention > checked_at then
      select r.religion into prior_religion from cms_intake_private.join_application_religion r
        where r.application_id = saved_id and r.expires_at > checked_at;
      if prior_religion is distinct from normalized_religion then
        raise exception using errcode = '22023', message = '같은 제출 요청의 내용이 변경되었습니다. 새 요청으로 다시 제출해 주세요.';
      end if;
    end if;
    return public.submit_join_application_v4(
      p_submission_id, p_join_info_id, p_applicant_name, p_birth_date, p_applicant_phone,
      p_guardian_phone, p_school, p_desired_parts, p_motivation, p_privacy_agreed,
      p_school_level, p_grade, p_department, p_gender, p_photo, p_recommendation, p_paper_fields);
  end if;

  normalized_fields := cms_intake_private.normalize_join_application_paper_fields(p_paper_fields);
  if (normalized_fields ?& required_fields) is not true then
    raise exception using errcode = '22023', message = '한자명과 영문명을 제외한 추가 작성 항목을 모두 입력해 주세요.';
  end if;
  if p_school_level = 'university' and coalesce(p_department, '') !~ '[^[:space:]]' then
    raise exception using errcode = '22023', message = '대학생은 학과를 입력해 주세요.';
  end if;
  if p_photo is null or p_photo = 'null'::jsonb then
    raise exception using errcode = '22023', message = '지원자 사진을 첨부해 주세요.';
  end if;
  if p_recommendation is null or p_recommendation = 'null'::jsonb then
    raise exception using errcode = '22023', message = '추천서 PDF를 첨부해 주세요.';
  end if;

  if not cms_intake_private.submit_join_application_v3(
    p_submission_id, p_join_info_id, p_applicant_name, p_birth_date, p_applicant_phone,
    p_guardian_phone, p_school, p_desired_parts, p_motivation, p_privacy_agreed,
    p_school_level, p_grade, p_department, p_gender, p_photo, p_recommendation) then
    return false;
  end if;
  update public.join_applications set paper_fields = normalized_fields
    where submission_id = p_submission_id returning id, created_at into strict saved_id, accepted_at;

  -- Use the writer's Seoul acceptance date. Any rejection rolls back the
  -- entire receipt, including attachments and pending notifications.
  if extract(year from age(((accepted_at at time zone 'Asia/Seoul')::date)::timestamp,
    p_birth_date::timestamp)) >= 14 then
    if p_religion_agreed is distinct from true then
      raise exception using errcode = '22023', message = consent_required;
    elsif normalized_religion is null then
      raise exception using errcode = '22023', message = '종교를 입력해 주세요.';
    end if;
  elsif p_religion_agreed is not null or p_religion is not null then
    raise exception using errcode = '22023', message = invalid_religion;
  end if;

  if normalized_religion is not null then
    insert into cms_intake_private.join_application_religion(application_id, religion, consented_at, expires_at)
    values (saved_id, normalized_religion, accepted_at, accepted_at + retention);
  end if;
  return true;
end $$;

notify pgrst, 'reload schema';
commit;
