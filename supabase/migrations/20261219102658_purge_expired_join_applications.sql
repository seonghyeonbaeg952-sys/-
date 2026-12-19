begin;
set local lock_timeout = '4s';

-- Online intake uses private bytea attachments. Never unlink historical
-- Storage objects: those must be reconciled through the Storage API first.
do $$
begin
  if exists (
    select from public.join_applications
    where nullif(photo_file_path, '') <> 'join-intake-v3:photo'
       or nullif(recommendation_file_path, '') <> 'join-intake-v3:recommendation'
  ) then
    raise exception 'Reconcile legacy application Storage references before enabling retention';
  end if;
end $$;

-- The receipt timestamp, not the last edit or archive flag, starts the clock.
-- Add a calendar year in Seoul before comparing, including Feb 29 receipts.
create function cms_intake_private.purge_expired_join_applications()
returns bigint
language sql security invoker set search_path = '' as $$
  with expired as (
    delete from public.join_applications
    where (created_at at time zone 'Asia/Seoul') + interval '1 year'
          <= (statement_timestamp() at time zone 'Asia/Seoul')
    returning submission_id
  ), removed_receipts as (
    delete from cms_intake_private.receipts r
    using expired e
    where r.kind = 'join' and r.request_id = e.submission_id
  )
  select count(*) from expired;
$$;

revoke all on function cms_intake_private.purge_expired_join_applications()
  from public, anon, authenticated, service_role;

comment on function cms_intake_private.purge_expired_join_applications() is
  'Delete expired online applications and their join receipts. Private photo and PDF bytes cascade. Religion expires independently at 90 days.';

-- pg_cron runs with the scheduling role. Never grant the browser a purge RPC.
select cron.schedule(
  'join-application-retention', '*/10 * * * *',
  'select cms_intake_private.purge_expired_join_applications();'
);

commit;
