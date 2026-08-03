-- Keep soft-deleted shop-sponsored draws out of shop-owner views.
-- Admin policies remain separate and can still inspect deleted rows.

drop policy if exists "Shop owners can view own shop lotteries" on public.lotteries;

create policy "Shop owners can view own shop lotteries"
on public.lotteries
for select
to authenticated
using (
  lotteries.deleted_at is null
  and exists (
    select 1
    from public.shops as s
    where s.id = lotteries.created_by_shop_id
      and s.owner_id = auth.uid()
  )
);
