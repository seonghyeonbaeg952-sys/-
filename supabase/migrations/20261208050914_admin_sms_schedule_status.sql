begin;

create or replace function public.admin_get_sms_notification_status()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  schedule_active boolean;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'Administrator access required';
  end if;

  begin
    if to_regclass('cron.job') is not null then
      select bool_or(job.active) into schedule_active
      from cron.job as job
      where job.jobname = 'admin-sms-notifications'
        and job.database = current_database();
    end if;
  exception when insufficient_privilege then
    schedule_active := null;
  end;

  return jsonb_build_object(
    'enabled', cms_notifications_private.sms_enabled(),
    'schedule_active', schedule_active,
    'pending_count', (select join_count + contact_count from cms_notifications_private.sms_pending where singleton),
    'last_accepted_at', (select max(finished_at) from cms_notifications_private.sms_dispatches where state = 'accepted'),
    'needs_review_count', (
      select count(*) from cms_notifications_private.sms_dispatches
      where state in ('rejected', 'unknown')
        or (state = 'dispatching' and created_at < statement_timestamp() - interval '3 minutes')
    )
  );
end;
$$;

commit;
