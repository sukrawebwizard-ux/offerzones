drop policy if exists "Users can view public lotteries" on public.lotteries;
create policy "Users can view public lotteries"
on public.lotteries
for select
using (
  deleted_at is null
  and (
    (
      coalesce(lottery_type, 'offerzone') = 'offerzone'
      and status in ('upcoming', 'active', 'completed')
    )
    or (
      lottery_type = 'shop_sponsored'
      and status in ('approved', 'completed')
    )
  )
);

drop policy if exists "Public can view active lotteries" on public.lotteries;
create policy "Public can view active lotteries"
on public.lotteries
for select
using (
  deleted_at is null
  and (
    (
      coalesce(lottery_type, 'offerzone') = 'offerzone'
      and status in ('upcoming', 'active', 'completed')
    )
    or (
      lottery_type = 'shop_sponsored'
      and status in ('approved', 'completed')
    )
  )
);
