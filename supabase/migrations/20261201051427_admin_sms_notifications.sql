begin;

create schema cms_notifications_private;
revoke all on schema cms_notifications_private from public, anon, authenticated, service_role;

create table cms_notifications_private.sms_pending (
  singleton boolean primary key default true check (singleton),
  join_count bigint not null default 0 check (join_count >= 0),
  contact_count bigint not null default 0 check (contact_count >= 0)
);
insert into cms_notifications_private.sms_pending default values;

create table cms_notifications_private.sms_dispatches (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default statement_timestamp(),
  finished_at timestamptz,
  state text not null default 'dispatching' check (state in ('dispatching', 'accepted', 'rejected', 'unknown')),
  provider_request_id text
);
create index sms_dispatches_created_at on cms_notifications_private.sms_dispatches (created_at);
alter table cms_notifications_private.sms_pending enable row level security;
alter table cms_notifications_private.sms_dispatches enable row level security;
revoke all on all tables in schema cms_notifications_private from public, anon, authenticated, service_role;

create function cms_notifications_private.sms_enabled()
returns boolean language sql stable set search_path = ''
as $$
  select exists (select 1 from vault.secrets where name = 'admin_sms_worker_url')
     and exists (select 1 from vault.secrets where name = 'admin_sms_worker_token');
$$;

create function cms_notifications_private.enqueue_sms()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if cms_notifications_private.sms_enabled() then
    update cms_notifications_private.sms_pending
    set join_count = join_count + (tg_argv[0] = 'join')::int,
        contact_count = contact_count + (tg_argv[0] = 'contact')::int
    where singleton;
  end if;
  return new;
exception when others then
  raise warning 'Admin SMS event could not be queued';
  return new;
end;
$$;

revoke all on all functions in schema cms_notifications_private from public, anon, authenticated, service_role;

-- The counters are part of the same transaction as the accepted submission.
create constraint trigger queue_join_application_sms
after insert on public.join_applications deferrable initially deferred
for each row execute function cms_notifications_private.enqueue_sms('join');

create constraint trigger queue_contact_sms
after insert on public.contacts deferrable initially deferred
for each row execute function cms_notifications_private.enqueue_sms('contact');

create function public.claim_admin_sms_notification(p_daily_limit integer, p_monthly_limit integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  pending cms_notifications_private.sms_pending%rowtype;
  dispatch_id bigint;
  todays_attempts bigint;
  months_attempts bigint;
begin
  if p_daily_limit is null or p_daily_limit not between 1 and 50
    or p_monthly_limit is null or p_monthly_limit not between 1 and 50
    or not cms_notifications_private.sms_enabled() then
    return null;
  end if;

  select * into strict pending from cms_notifications_private.sms_pending where singleton for update;
  delete from cms_notifications_private.sms_dispatches where created_at < statement_timestamp() - interval '45 days';

  if pending.join_count + pending.contact_count = 0 then
    return null;
  end if;

  select count(*) filter (where created_at >= date_trunc('day', statement_timestamp(), 'Asia/Seoul')), count(*)
    into todays_attempts, months_attempts
    from cms_notifications_private.sms_dispatches
    where created_at >= date_trunc('month', statement_timestamp(), 'Asia/Seoul');
  if todays_attempts >= p_daily_limit or months_attempts >= p_monthly_limit then
    return null;
  end if;

  insert into cms_notifications_private.sms_dispatches default values returning id into dispatch_id;
  update cms_notifications_private.sms_pending set join_count = 0, contact_count = 0 where singleton;
  return jsonb_build_object('id', dispatch_id::text, 'join_count', pending.join_count, 'contact_count', pending.contact_count);
end;
$$;

create function public.complete_admin_sms_notification(p_dispatch_id bigint, p_state text, p_provider_request_id text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_state not in ('accepted', 'rejected', 'unknown') or p_state is null
    or ((p_state = 'accepted') <> (nullif(btrim(p_provider_request_id), '') is not null)) then
    return false;
  end if;

  update cms_notifications_private.sms_dispatches
  set state = p_state, finished_at = statement_timestamp(), provider_request_id = left(p_provider_request_id, 128)
  where id = p_dispatch_id and state = 'dispatching';
  return found;
end;
$$;

create function public.admin_get_sms_notification_status()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception using errcode = '42501', message = 'Administrator access required';
  end if;

  return jsonb_build_object(
    'enabled', cms_notifications_private.sms_enabled(),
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

revoke all on function public.claim_admin_sms_notification(integer, integer) from public, anon, authenticated, service_role;
revoke all on function public.complete_admin_sms_notification(bigint, text, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_get_sms_notification_status() from public, anon, authenticated, service_role;
grant execute on function public.claim_admin_sms_notification(integer, integer) to service_role;
grant execute on function public.complete_admin_sms_notification(bigint, text, text) to service_role;
grant execute on function public.admin_get_sms_notification_status() to authenticated;

commit;
