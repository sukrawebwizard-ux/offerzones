insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lottery-covers',
  'lottery-covers',
  true,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view lottery cover images" on storage.objects;
create policy "Public can view lottery cover images"
on storage.objects for select
using (bucket_id = 'lottery-covers');

drop policy if exists "Shop owners upload own lottery cover images" on storage.objects;
create policy "Shop owners upload own lottery cover images"
on storage.objects for insert
with check (
  bucket_id = 'lottery-covers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
);

drop policy if exists "Shop owners update own lottery cover images" on storage.objects;
create policy "Shop owners update own lottery cover images"
on storage.objects for update
using (
  bucket_id = 'lottery-covers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
)
with check (
  bucket_id = 'lottery-covers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
);

drop policy if exists "Shop owners delete own lottery cover images" on storage.objects;
create policy "Shop owners delete own lottery cover images"
on storage.objects for delete
using (
  bucket_id = 'lottery-covers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
);

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'lotteries_status_check'
      and conrelid = 'public.lotteries'::regclass
  ) then
    alter table public.lotteries drop constraint lotteries_status_check;
  end if;
end;
$$;

alter table public.lotteries
add constraint lotteries_status_check
check (status in ('upcoming', 'active', 'completed', 'cancelled', 'draft', 'pending_approval', 'approved', 'changes_requested', 'rejected'));

drop policy if exists "Approved lottery hosts can edit own unapproved shop lotteries" on public.lotteries;
create policy "Approved lottery hosts can edit own unapproved shop lotteries"
on public.lotteries
for update
to authenticated
using (
  lottery_type = 'shop_sponsored'
  and status in ('draft', 'changes_requested', 'rejected')
  and exists (
    select 1
    from public.shops as s
    where s.id = lotteries.created_by_shop_id
      and s.owner_id = auth.uid()
      and s.lottery_host_status = 'approved'
  )
)
with check (
  lottery_type = 'shop_sponsored'
  and status in ('draft', 'pending_approval')
  and exists (
    select 1
    from public.shops as s
    where s.id = lotteries.created_by_shop_id
      and s.owner_id = auth.uid()
      and s.lottery_host_status = 'approved'
  )
);

drop function if exists public.review_shop_lottery(uuid, text, text);

create or replace function public.review_shop_lottery(
  p_target_lottery_id uuid,
  p_review_action text,
  p_review_note text default null
)
returns public.lotteries
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_target_lottery public.lotteries%rowtype;
  v_target_shop public.shops%rowtype;
  v_next_status text;
  v_notification_title text;
  v_notification_message text;
  v_notification_type text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can review shop lotteries';
  end if;

  if p_review_action not in ('approve', 'reject', 'request_changes') then
    raise exception 'Unsupported lottery review action';
  end if;

  select l.*
  into v_target_lottery
  from public.lotteries as l
  where l.id = p_target_lottery_id
    and l.lottery_type = 'shop_sponsored'
  for update;

  if v_target_lottery.id is null then
    raise exception 'Shop lottery not found';
  end if;

  select s.*
  into v_target_shop
  from public.shops as s
  where s.id = v_target_lottery.created_by_shop_id;

  v_next_status := case p_review_action
    when 'approve' then 'approved'
    when 'reject' then 'rejected'
    when 'request_changes' then 'changes_requested'
  end;

  update public.lotteries as l
  set
    status = v_next_status,
    admin_note = nullif(btrim(p_review_note), ''),
    approved_at = case when p_review_action = 'approve' then now() else l.approved_at end,
    approved_by = case when p_review_action = 'approve' then auth.uid() else l.approved_by end,
    rejected_at = case when p_review_action = 'reject' then now() else l.rejected_at end,
    featured_boost_until = case when p_review_action = 'approve' then now() + interval '7 days' else l.featured_boost_until end
  where l.id = p_target_lottery_id
  returning l.*
  into v_target_lottery;

  if p_review_action = 'approve' then
    v_notification_type := 'shop_lottery_approved';
    v_notification_title := 'Lottery approved';
    v_notification_message := coalesce(v_target_lottery.title, 'Your lottery') || ' is now public.';
  elsif p_review_action = 'reject' then
    v_notification_type := 'shop_lottery_rejected';
    v_notification_title := 'Lottery rejected';
    v_notification_message := coalesce(v_target_lottery.title, 'Your lottery') || ' was rejected.';
  else
    v_notification_type := 'shop_lottery_changes_requested';
    v_notification_title := 'Lottery requires changes';
    v_notification_message := coalesce(v_target_lottery.title, 'Your lottery') || ' needs changes before approval.';
  end if;

  perform public.notify_profile(
    v_target_shop.owner_id,
    'shop_owner',
    v_notification_type,
    v_notification_title,
    v_notification_message,
    'lottery',
    v_target_lottery.id,
    jsonb_build_object(
      'target_url', '/shop/lottery',
      'shop_id', v_target_shop.id,
      'shop_name', v_target_shop.name,
      'lottery_title', v_target_lottery.title,
      'admin_note', v_target_lottery.admin_note
    ),
    'shop_lottery_review:' || p_review_action || ':' || v_target_lottery.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISSMS')
  );

  return v_target_lottery;
end;
$$;

revoke execute on function public.review_shop_lottery(uuid, text, text) from public;
grant execute on function public.review_shop_lottery(uuid, text, text) to authenticated;
