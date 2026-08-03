alter table public.reviews
add column if not exists shop_reply text;

alter table public.reviews
add column if not exists shop_replied_at timestamp with time zone;

alter table public.reviews
add column if not exists shop_reply_by uuid references public.profiles(id) on delete set null;

alter table public.reviews
add column if not exists status text not null default 'published';

drop policy if exists "Shop owners can view own shop reviews" on public.reviews;
create policy "Shop owners can view own shop reviews"
on public.reviews
for select
to authenticated
using (
  exists (
    select 1
    from public.shops
    where shops.id = reviews.shop_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Shop owners can reply to own shop reviews" on public.reviews;
create policy "Shop owners can reply to own shop reviews"
on public.reviews
for update
to authenticated
using (
  exists (
    select 1
    from public.shops
    where shops.id = reviews.shop_id
      and shops.owner_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.shops
    where shops.id = reviews.shop_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Public can view reviews" on public.reviews;
drop policy if exists "Public can view published reviews" on public.reviews;
create policy "Public can view published reviews"
on public.reviews
for select
using (coalesce(status, 'published') = 'published');
