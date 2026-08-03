-- Migration note for public shop detail enhancements.
-- Keep both guards so this migration is safe across environments.
alter table public.shops
add column if not exists opening_hours jsonb;

alter table public.shops
add column if not exists social_links jsonb;
