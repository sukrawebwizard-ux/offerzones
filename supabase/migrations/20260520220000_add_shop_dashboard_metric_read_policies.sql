drop policy if exists "Shop owners can view saves for own offers" on public.saved_offers;
create policy "Shop owners can view saves for own offers"
on public.saved_offers
for select
to authenticated
using (
  exists (
    select 1
    from public.offers
    join public.shops on shops.id = offers.shop_id
    where offers.id = saved_offers.offer_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Shop owners can view events for own shop analytics" on public.user_events;
create policy "Shop owners can view events for own shop analytics"
on public.user_events
for select
to authenticated
using (
  (
    entity_type = 'shop'
    and exists (
      select 1
      from public.shops
      where shops.id = user_events.entity_id
        and shops.owner_id = auth.uid()
    )
  )
  or (
    entity_type = 'offer'
    and exists (
      select 1
      from public.offers
      join public.shops on shops.id = offers.shop_id
      where offers.id = user_events.entity_id
        and shops.owner_id = auth.uid()
    )
  )
);
