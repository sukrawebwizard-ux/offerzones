alter table public.lotteries
add column if not exists winner_published boolean default true;

update public.lotteries
set winner_published = true
where winner_published is null;

alter table public.lotteries
alter column winner_published set default true;

drop policy if exists "Users can view completed draw results" on public.lottery_draw_results;
create policy "Users can view completed draw results"
on public.lottery_draw_results
for select
using (
  exists (
    select 1
    from public.lotteries
    where lotteries.id = lottery_draw_results.lottery_id
      and lotteries.status = 'completed'
      and coalesce(lotteries.winner_published, true) = true
  )
);

drop policy if exists "Admins can manage lotteries" on public.lotteries;
create policy "Admins can manage lotteries"
on public.lotteries
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can manage lottery entries" on public.lottery_entries;
create policy "Admins can manage lottery entries"
on public.lottery_entries
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can manage draw results" on public.lottery_draw_results;
create policy "Admins can manage draw results"
on public.lottery_draw_results
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());
