create extension if not exists "uuid-ossp";

create table if not exists public.reports (
  id uuid primary key default extensions.uuid_generate_v4(),
  reporter_id uuid references public.profiles(id) on delete set null,
  reporter_role text not null,
  target_type text not null check (target_type in ('review', 'offer', 'shop')),
  target_id uuid not null,
  shop_id uuid references public.shops(id) on delete set null,
  offer_id uuid references public.offers(id) on delete set null,
  review_id uuid references public.reviews(id) on delete set null,
  reason text not null,
  comment text,
  status text default 'pending' check (status in ('pending', 'reviewed', 'dismissed', 'action_taken')),
  admin_action text check (admin_action is null or admin_action in ('suspend', 'revert', 'block', 'delete', 'dismiss')),
  admin_note text,
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamp,
  created_at timestamp default now()
);

create index if not exists reports_status_idx on public.reports(status);
create index if not exists reports_target_idx on public.reports(target_type, target_id);
create index if not exists reports_created_at_idx on public.reports(created_at desc);
create index if not exists reports_shop_id_idx on public.reports(shop_id);
create index if not exists reports_offer_id_idx on public.reports(offer_id);
create index if not exists reports_review_id_idx on public.reports(review_id);

create unique index if not exists reports_unique_reporter_target_pending
on public.reports(reporter_id, target_type, target_id)
where status = 'pending';

alter table public.shops
add column if not exists moderation_status text default 'active';

alter table public.offers
add column if not exists moderation_status text default 'active';

alter table public.reviews
add column if not exists moderation_status text default 'active';

alter table public.reviews
add column if not exists status text default 'published';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'reviews_status_check'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews drop constraint reviews_status_check;
  end if;
end;
$$;

alter table public.reviews
add constraint reviews_status_check
check (status in ('published', 'pending', 'hidden', 'reported'));

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'shops_moderation_status_check'
      and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops drop constraint shops_moderation_status_check;
  end if;
end;
$$;

alter table public.shops
add constraint shops_moderation_status_check
check (moderation_status in ('active', 'suspended', 'blocked', 'deleted'));

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'offers_moderation_status_check'
      and conrelid = 'public.offers'::regclass
  ) then
    alter table public.offers drop constraint offers_moderation_status_check;
  end if;
end;
$$;

alter table public.offers
add constraint offers_moderation_status_check
check (moderation_status in ('active', 'suspended', 'blocked', 'deleted'));

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'reviews_moderation_status_check'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews drop constraint reviews_moderation_status_check;
  end if;
end;
$$;

alter table public.reviews
add constraint reviews_moderation_status_check
check (moderation_status in ('active', 'suspended', 'blocked', 'deleted'));

create index if not exists shops_moderation_status_idx on public.shops(moderation_status);
create index if not exists offers_moderation_status_idx on public.offers(moderation_status);
create index if not exists reviews_moderation_status_idx on public.reviews(moderation_status);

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
    'offer_unsave',
    'shop_follow',
    'shop_unfollow',
    'profile_view',
    'profile_update',
    'profile_avatar_update',
    'offer_report',
    'shop_report',
    'review_report'
  )
);

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'user_events_entity_type_check'
      and conrelid = 'public.user_events'::regclass
  ) then
    alter table public.user_events drop constraint user_events_entity_type_check;
  end if;
end;
$$;

alter table public.user_events
add constraint user_events_entity_type_check
check (entity_type in ('offer', 'shop', 'search', 'profile', 'review'));

alter table public.reports enable row level security;

drop policy if exists "Users can report offers and shops" on public.reports;
create policy "Users can report offers and shops"
on public.reports
for insert
to authenticated
with check (
  reporter_id = auth.uid()
  and reporter_role = 'user'
  and target_type in ('offer', 'shop')
);

drop policy if exists "Shop owners can report own shop reviews" on public.reports;
create policy "Shop owners can report own shop reviews"
on public.reports
for insert
to authenticated
with check (
  reporter_id = auth.uid()
  and reporter_role = 'shop_owner'
  and target_type = 'review'
  and review_id = target_id
  and exists (
    select 1
    from public.reviews
    join public.shops on shops.id = reviews.shop_id
    where reviews.id = reports.review_id
      and reviews.shop_id = reports.shop_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Admins can view all reports" on public.reports;
create policy "Admins can view all reports"
on public.reports
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
);

drop policy if exists "Admins can update reports" on public.reports;
create policy "Admins can update reports"
on public.reports
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
);

drop policy if exists "Users can view own reports" on public.reports;
create policy "Users can view own reports"
on public.reports
for select
to authenticated
using (reporter_id = auth.uid());

drop policy if exists "Admins can update shops for moderation" on public.shops;
create policy "Admins can update shops for moderation"
on public.shops
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
);

drop policy if exists "Admins can update offers for moderation" on public.offers;
create policy "Admins can update offers for moderation"
on public.offers
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
);

drop policy if exists "Admins can update reviews for moderation status" on public.reviews;
create policy "Admins can update reviews for moderation status"
on public.reviews
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  )
);
