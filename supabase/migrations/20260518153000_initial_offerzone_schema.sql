create extension if not exists "uuid-ossp";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text default 'user' check (role in ('user', 'shop_owner', 'admin')),
  date_of_birth date,
  created_at timestamp with time zone default now()
);

create table if not exists public.shops (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid references public.profiles(id) on delete set null,
  name text not null,
  description text,
  vat_number text,
  phone text,
  email text,
  address text,
  latitude double precision,
  longitude double precision,
  cover_photo text,
  profile_photo text,
  category text,
  status text default 'pending' check (status in ('pending', 'verified', 'suspended')),
  opening_hours jsonb,
  created_at timestamp with time zone default now()
);

create table if not exists public.offers (
  id uuid primary key default uuid_generate_v4(),
  shop_id uuid references public.shops(id) on delete cascade,
  title text not null,
  description text,
  image text,
  offer_type text not null check (offer_type in ('online', 'walk_in')),
  external_url text,
  old_price numeric(10, 2),
  new_price numeric(10, 2),
  discount_percent numeric(5, 2) generated always as (
    case
      when old_price > 0
      then round(((old_price - new_price) / old_price) * 100, 2)
      else 0
    end
  ) stored,
  category text,
  stock_limit integer,
  used_count integer default 0,
  expiry_date timestamp with time zone,
  status text default 'active' check (status in ('active', 'expired', 'draft')),
  is_verified boolean default false,
  created_at timestamp with time zone default now()
);

create table if not exists public.reviews (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete cascade,
  offer_id uuid references public.offers(id) on delete cascade,
  rating integer check (rating >= 1 and rating <= 5),
  comment text,
  image text,
  created_at timestamp with time zone default now()
);

create table if not exists public.user_events (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('search', 'offer_view', 'offer_click', 'shop_view', 'offer_save')),
  entity_type text check (entity_type in ('offer', 'shop', 'search')),
  entity_id uuid,
  metadata jsonb,
  created_at timestamp with time zone default now()
);

create table if not exists public.shop_invites (
  id uuid primary key default uuid_generate_v4(),
  email text not null,
  shop_name text not null,
  token text unique,
  role text default 'shop_owner' check (role in ('shop_owner', 'admin')),
  used boolean default false,
  expires_at timestamp with time zone,
  created_at timestamp with time zone default now()
);

create table if not exists public.lotteries (
  id uuid primary key default uuid_generate_v4(),
  title text,
  description text,
  prize text,
  draw_date timestamp with time zone,
  status text default 'upcoming' check (status in ('upcoming', 'active', 'completed')),
  created_at timestamp with time zone default now()
);

create table if not exists public.lottery_participants (
  id uuid primary key default uuid_generate_v4(),
  lottery_id uuid references public.lotteries(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamp with time zone default now(),
  unique (lottery_id, user_id)
);

create table if not exists public.saved_offers (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade,
  offer_id uuid references public.offers(id) on delete cascade,
  created_at timestamp with time zone default now(),
  unique (user_id, offer_id)
);

create index if not exists shops_owner_id_idx on public.shops(owner_id);
create index if not exists offers_shop_id_idx on public.offers(shop_id);
create index if not exists offers_status_idx on public.offers(status);
create index if not exists offers_category_idx on public.offers(category);
create index if not exists reviews_shop_id_idx on public.reviews(shop_id);
create index if not exists reviews_offer_id_idx on public.reviews(offer_id);
create index if not exists user_events_user_id_idx on public.user_events(user_id);
create index if not exists user_events_event_type_idx on public.user_events(event_type);
create index if not exists saved_offers_user_id_idx on public.saved_offers(user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.email
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin(user_id uuid default auth.uid())
returns boolean
language sql
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = user_id
      and role = 'admin'
  );
$$;

create or replace function public.is_shop_owner(user_id uuid default auth.uid())
returns boolean
language sql
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = user_id
      and role = 'shop_owner'
  );
$$;

alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.offers enable row level security;
alter table public.reviews enable row level security;
alter table public.user_events enable row level security;
alter table public.shop_invites enable row level security;
alter table public.lotteries enable row level security;
alter table public.lottery_participants enable row level security;
alter table public.saved_offers enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
on public.profiles for select
using (auth.uid() = id);

drop policy if exists "Users can create own profile" on public.profiles;
create policy "Users can create own profile"
on public.profiles for insert
with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles for update
using (auth.uid() = id)
with check (auth.uid() = id);

revoke update on public.profiles from authenticated;
grant update (full_name, date_of_birth) on public.profiles to authenticated;

drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles"
on public.profiles for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public can view verified shops" on public.shops;
create policy "Public can view verified shops"
on public.shops for select
using (status = 'verified');

drop policy if exists "Shop owners manage own shop" on public.shops;
create policy "Shop owners manage own shop"
on public.shops for all
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "Admins can manage shops" on public.shops;
create policy "Admins can manage shops"
on public.shops for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public can view active offers" on public.offers;
create policy "Public can view active offers"
on public.offers for select
using (status = 'active');

drop policy if exists "Shop owners manage own offers" on public.offers;
create policy "Shop owners manage own offers"
on public.offers for all
using (
  exists (
    select 1
    from public.shops
    where shops.id = offers.shop_id
      and shops.owner_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.shops
    where shops.id = offers.shop_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Admins can manage offers" on public.offers;
create policy "Admins can manage offers"
on public.offers for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public can view reviews" on public.reviews;
create policy "Public can view reviews"
on public.reviews for select
using (true);

drop policy if exists "Users can create own reviews" on public.reviews;
create policy "Users can create own reviews"
on public.reviews for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can manage own reviews" on public.reviews;
create policy "Users can manage own reviews"
on public.reviews for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own reviews" on public.reviews;
create policy "Users can delete own reviews"
on public.reviews for delete
using (auth.uid() = user_id);

drop policy if exists "Admins can manage reviews" on public.reviews;
create policy "Admins can manage reviews"
on public.reviews for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Users can create own events" on public.user_events;
create policy "Users can create own events"
on public.user_events for insert
with check (user_id is null or auth.uid() = user_id);

drop policy if exists "Users can view own events" on public.user_events;
create policy "Users can view own events"
on public.user_events for select
using (auth.uid() = user_id);

drop policy if exists "Admins can view events" on public.user_events;
create policy "Admins can view events"
on public.user_events for select
using (public.is_admin());

drop policy if exists "Admins can manage shop invites" on public.shop_invites;
create policy "Admins can manage shop invites"
on public.shop_invites for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Public can view active lotteries" on public.lotteries;
create policy "Public can view active lotteries"
on public.lotteries for select
using (status in ('upcoming', 'active'));

drop policy if exists "Admins can manage lotteries" on public.lotteries;
create policy "Admins can manage lotteries"
on public.lotteries for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Users can view own lottery entries" on public.lottery_participants;
create policy "Users can view own lottery entries"
on public.lottery_participants for select
using (auth.uid() = user_id);

drop policy if exists "Users can join lotteries" on public.lottery_participants;
create policy "Users can join lotteries"
on public.lottery_participants for insert
with check (auth.uid() = user_id);

drop policy if exists "Admins can manage lottery entries" on public.lottery_participants;
create policy "Admins can manage lottery entries"
on public.lottery_participants for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Users can view own saved offers" on public.saved_offers;
create policy "Users can view own saved offers"
on public.saved_offers for select
using (auth.uid() = user_id);

drop policy if exists "Users can save offers" on public.saved_offers;
create policy "Users can save offers"
on public.saved_offers for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can remove own saved offers" on public.saved_offers;
create policy "Users can remove own saved offers"
on public.saved_offers for delete
using (auth.uid() = user_id);

drop policy if exists "Admins can manage saved offers" on public.saved_offers;
create policy "Admins can manage saved offers"
on public.saved_offers for all
using (public.is_admin())
with check (public.is_admin());
