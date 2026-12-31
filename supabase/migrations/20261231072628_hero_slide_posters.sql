begin;
set local lock_timeout = '4s';

-- Existing slides keep the standard photo layout and its navigation.
alter table public.hero_slides
  add column if not exists poster_only boolean not null default false,
  add column if not exists mobile_image_url text,
  add column if not exists poster_href text;

notify pgrst, 'reload schema';
commit;
