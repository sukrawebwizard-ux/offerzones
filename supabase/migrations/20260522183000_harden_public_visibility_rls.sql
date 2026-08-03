-- Harden public reads so moderated content cannot leak through broad RLS.
-- Admin policies and shop-owner own-item policies remain separate and still allow
-- privileged users to inspect moderated records where needed.

drop policy if exists "Public can view verified shops" on public.shops;
drop policy if exists "Public can view safe shops" on public.shops;
create policy "Public can view safe shops"
on public.shops
for select
using (
  status in ('verified', 'active')
  and coalesce(moderation_status, 'active') not in ('suspended', 'blocked', 'deleted')
);

drop policy if exists "Public can view active offers" on public.offers;
drop policy if exists "Public can view safe active offers" on public.offers;
create policy "Public can view safe active offers"
on public.offers
for select
using (
  status = 'active'
  and coalesce(moderation_status, 'active') not in ('suspended', 'blocked', 'deleted')
  and exists (
    select 1
    from public.shops
    where shops.id = offers.shop_id
      and shops.status in ('verified', 'active')
      and coalesce(shops.moderation_status, 'active') not in ('suspended', 'blocked', 'deleted')
  )
);

drop policy if exists "Public can view reviews" on public.reviews;
drop policy if exists "Public can view published reviews" on public.reviews;
drop policy if exists "Public can view safe published reviews" on public.reviews;
create policy "Public can view safe published reviews"
on public.reviews
for select
using (
  coalesce(status, 'published') = 'published'
  and coalesce(moderation_status, 'active') not in ('suspended', 'blocked', 'deleted')
  and exists (
    select 1
    from public.shops
    where shops.id = reviews.shop_id
      and shops.status in ('verified', 'active')
      and coalesce(shops.moderation_status, 'active') not in ('suspended', 'blocked', 'deleted')
  )
);

comment on policy "Public can view safe shops" on public.shops is
'Public users can only read active/verified shops that are not suspended, blocked, or deleted.';

comment on policy "Public can view safe active offers" on public.offers is
'Public users can only read active, non-moderated offers belonging to publicly visible shops.';

comment on policy "Public can view safe published reviews" on public.reviews is
'Public users can only read published, non-moderated reviews for publicly visible shops.';
