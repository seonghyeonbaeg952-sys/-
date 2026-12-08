begin;
set local lock_timeout = '4s';

create table cms_intake_private.join_application_religion (
  application_id uuid primary key references public.join_applications(id) on delete cascade,
  religion text not null check (char_length(religion) between 1 and 100),
  consented_at timestamptz not null,
  expires_at timestamptz not null check (expires_at - consented_at = interval '2160 hours')
);
create index join_application_religion_expires_at_idx on cms_intake_private.join_application_religion(expires_at);

alter table cms_intake_private.join_application_religion enable row level security;
alter table cms_intake_private.join_application_religion force row level security;
revoke all on cms_intake_private.join_application_religion from public, anon, authenticated, service_role;

comment on table cms_intake_private.join_application_religion is
  'Separately consented religion answers. Administrator print reads expire 90 days after acceptance and a daily job purges expired rows.';

create function cms_intake_private.purge_expired_join_application_religion()
returns bigint
language plpgsql set search_path = '' as $$
declare deleted_count bigint;
begin
  delete from cms_intake_private.join_application_religion where expires_at <= statement_timestamp();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end $$;

create function public.submit_join_application_v5(
  p_submission_id uuid, p_join_info_id uuid, p_applicant_name text, p_birth_date date,
  p_applicant_phone text, p_guardian_phone text, p_school text, p_desired_parts text[],
  p_motivation text, p_privacy_agreed boolean, p_school_level text, p_grade text,
  p_department text, p_gender text, p_photo jsonb, p_recommendation jsonb, p_paper_fields jsonb,
  p_religion text default null, p_religion_agreed boolean default false
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  retention constant interval := interval '2160 hours';
  invalid_religion constant text := '종교 항목과 별도 동의 내용을 확인해 주세요.';
  normalized_religion text := nullif(regexp_replace(p_religion, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  application public.join_applications%rowtype;
  prior_religion text;
  was_accepted boolean;
  accepted boolean;
  checked_at timestamptz;
begin
  if normalized_religion is not null and (p_religion_agreed is distinct from true
    or cms_intake_private.text_ok(to_jsonb(normalized_religion), 100, true) is not true) then
    raise exception using errcode = '22023', message = invalid_religion;
  end if;

  -- Share the v3/v4 request lock. A religious answer can be added only when
  -- the underlying receipt is first accepted, in the same transaction.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_submission_id::text, 0));
  select * into application from public.join_applications where submission_id = p_submission_id;
  was_accepted := found;
  checked_at := clock_timestamp();
  if was_accepted and application.created_at + retention > checked_at then
    select r.religion into prior_religion from cms_intake_private.join_application_religion r
      where r.application_id = application.id and r.expires_at > checked_at;
    if prior_religion is distinct from normalized_religion then
      raise exception using errcode = '22023', message = '같은 제출 요청의 내용이 변경되었습니다. 새 요청으로 다시 제출해 주세요.';
    end if;
  end if;

  -- Once the retention period has passed, only v4's original receipt can be
  -- retried. No digest of expired religion is needed to prevent restoration.
  accepted := public.submit_join_application_v4(p_submission_id, p_join_info_id, p_applicant_name, p_birth_date,
    p_applicant_phone, p_guardian_phone, p_school, p_desired_parts, p_motivation, p_privacy_agreed,
    p_school_level, p_grade, p_department, p_gender, p_photo, p_recommendation, p_paper_fields);
  if accepted and not was_accepted and normalized_religion is not null then
    select * into strict application from public.join_applications where submission_id = p_submission_id;
    if (extract(year from age(((application.created_at at time zone 'Asia/Seoul')::date)::timestamp,
      application.birth_date::timestamp)) >= 14) is not true then
      raise exception using errcode = '22023', message = invalid_religion;
    end if;
    insert into cms_intake_private.join_application_religion(application_id, religion, consented_at, expires_at)
    values (application.id, normalized_religion, application.created_at, application.created_at + retention);
  end if;
  return accepted;
end $$;

create function public.get_join_application_religion(p_application_id uuid)
returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception using errcode = '42501', message = '관리자 권한이 필요합니다.';
  end if;
  return (select r.religion from cms_intake_private.join_application_religion r
    where r.application_id = p_application_id and r.expires_at > statement_timestamp());
end $$;

revoke all on function cms_intake_private.purge_expired_join_application_religion() from public, anon, authenticated, service_role;
revoke all on function public.submit_join_application_v5(uuid, uuid, text, date, text, text, text, text[], text, boolean, text, text, text, text, jsonb, jsonb, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.submit_join_application_v5(uuid, uuid, text, date, text, text, text, text[], text, boolean, text, text, text, text, jsonb, jsonb, jsonb, text, boolean) to anon, authenticated;
revoke all on function public.get_join_application_religion(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_join_application_religion(uuid) to authenticated;

do $$ begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('join-application-religion-retention', '15 18 * * *',
      'select cms_intake_private.purge_expired_join_application_religion()');
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
