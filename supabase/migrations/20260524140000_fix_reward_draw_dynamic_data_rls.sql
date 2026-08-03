alter table public.lottery_entries enable row level security;
alter table public.lotteries enable row level security;
alter table public.offer_claims enable row level security;
alter table public.offers enable row level security;

create index if not exists lottery_entries_user_id_idx
on public.lottery_entries(user_id);

create index if not exists lottery_entries_created_at_idx
on public.lottery_entries(created_at desc);

create index if not exists offer_claims_shop_id_idx
on public.offer_claims(shop_id);

create index if not exists offer_claims_offer_id_idx
on public.offer_claims(offer_id);

drop policy if exists "Users can view own lottery entries" on public.lottery_entries;
create policy "Users can view own lottery entries"
on public.lottery_entries
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Admins can view all lottery entries" on public.lottery_entries;
create policy "Admins can view all lottery entries"
on public.lottery_entries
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

drop policy if exists "Users can view public lotteries" on public.lotteries;
create policy "Users can view public lotteries"
on public.lotteries
for select
using (status in ('upcoming', 'active', 'completed'));

drop policy if exists "Admins can view all lotteries" on public.lotteries;
create policy "Admins can view all lotteries"
on public.lotteries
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

drop policy if exists "Shop owners can view own shop claims" on public.offer_claims;
create policy "Shop owners can view own shop claims"
on public.offer_claims
for select
to authenticated
using (
  exists (
    select 1
    from public.shops
    where shops.id = offer_claims.shop_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Shop owners can view own offers" on public.offers;
create policy "Shop owners can view own offers"
on public.offers
for select
to authenticated
using (
  exists (
    select 1
    from public.shops
    where shops.id = offers.shop_id
      and shops.owner_id = auth.uid()
  )
);
