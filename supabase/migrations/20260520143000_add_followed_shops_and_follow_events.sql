create extension if not exists "uuid-ossp";

create table if not exists public.followed_shops (
  id uuid primary key default extensions.uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete cascade,
  notifications_enabled boolean default true,
  created_at timestamp with time zone default now(),
  unique (user_id, shop_id)
);

create index if not exists followed_shops_shop_id_idx on public.followed_shops(shop_id);
create index if not exists followed_shops_user_id_idx on public.followed_shops(user_id);

alter table public.followed_shops enable row level security;

drop policy if exists "Users can view own followed shops" on public.followed_shops;
create policy "Users can view own followed shops"
on public.followed_shops for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can follow shops" on public.followed_shops;
create policy "Users can follow shops"
on public.followed_shops for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can unfollow own shops" on public.followed_shops;
create policy "Users can unfollow own shops"
on public.followed_shops for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Public can view shop followers" on public.followed_shops;
create policy "Public can view shop followers"
on public.followed_shops for select
using (true);

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'user_events_event_type_check'
      and conrelid = 'public.user_events'::regclass
  ) then
    alter table public.user_events drop constraint user_events_event_type_check;
  end if;
end;
$$;

alter table public.user_events
add constraint user_events_event_type_check
check (
  event_type in (
    'search',
    'offer_view',
    'offer_click',
    'shop_view',
    'offer_save',
    'shop_follow',
    'shop_unfollow'
  )
);
