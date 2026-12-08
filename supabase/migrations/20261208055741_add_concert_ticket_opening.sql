begin;
set local lock_timeout = '4s';

alter table public.concerts
  add column ticket_opens_at timestamptz;

notify pgrst, 'reload schema';
commit;
