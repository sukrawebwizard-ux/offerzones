create extension if not exists "uuid-ossp";

create or replace function public.insert_notification(
  p_recipient_id uuid,
  p_recipient_role text,
  p_type text,
  p_title text,
  p_message text default null,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_dedupe_key text default null,
  p_metadata jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_recipient_id is null or p_recipient_role is null or p_type is null or p_title is null then
    return;
  end if;

  if p_dedupe_key is not null and exists (
    select 1
    from public.notifications as n
    where n.dedupe_key = p_dedupe_key
  ) then
    return;
  end if;

  insert into public.notifications as n (
    recipient_id,
    recipient_role,
    type,
    title,
    message,
    entity_type,
    entity_id,
    is_read,
    dedupe_key,
    metadata
  )
  values (
    p_recipient_id,
    p_recipient_role,
    p_type,
    p_title,
    p_message,
    p_entity_type,
    p_entity_id,
    false,
    p_dedupe_key,
    p_metadata
  )
  on conflict (dedupe_key) do nothing;
exception
  when others then
    raise warning 'Notification insert failed for recipient %, type %, entity %: %',
      p_recipient_id, p_type, p_entity_id, sqlerrm;
end;
$$;

drop function if exists public.notify_admins(text, text, text, text, uuid, jsonb, text);

create or replace function public.notify_admins(
  p_notification_type text,
  p_notification_title text,
  p_notification_message text,
  p_notification_entity_type text,
  p_notification_entity_id uuid,
  p_notification_metadata jsonb default '{}'::jsonb,
  p_dedupe_prefix text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_admin_profile record;
  v_dedupe_key text;
begin
  for v_admin_profile in
    select p.id
    from public.profiles as p
    where p.role = 'admin'
  loop
    v_dedupe_key := case
      when p_dedupe_prefix is null then null
      else p_dedupe_prefix || ':' || v_admin_profile.id::text || ':' || p_notification_entity_id::text
    end;

    perform public.insert_notification(
      v_admin_profile.id,
      'admin',
      p_notification_type,
      p_notification_title,
      p_notification_message,
      p_notification_entity_type,
      p_notification_entity_id,
      v_dedupe_key,
      p_notification_metadata
    );
  end loop;
exception
  when others then
    raise warning 'Admin notification fanout failed for type %, entity %: %',
      p_notification_type, p_notification_entity_id, sqlerrm;
end;
$$;

drop function if exists public.notify_profile(uuid, text, text, text, text, text, uuid, jsonb, text);

create or replace function public.notify_profile(
  p_target_profile_id uuid,
  p_target_role text,
  p_notification_type text,
  p_notification_title text,
  p_notification_message text,
  p_notification_entity_type text,
  p_notification_entity_id uuid,
  p_notification_metadata jsonb default '{}'::jsonb,
  p_dedupe_key text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_target_profile_id is null then
    return;
  end if;

  perform public.insert_notification(
    p_target_profile_id,
    p_target_role,
    p_notification_type,
    p_notification_title,
    p_notification_message,
    p_notification_entity_type,
    p_notification_entity_id,
    p_dedupe_key,
    p_notification_metadata
  );
exception
  when others then
    raise warning 'Profile notification failed for recipient %, type %, entity %: %',
      p_target_profile_id, p_notification_type, p_notification_entity_id, sqlerrm;
end;
$$;

drop function if exists public.request_lottery_host_access(uuid);

create or replace function public.request_lottery_host_access(p_target_shop_id uuid)
returns public.shops
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_target_shop public.shops%rowtype;
  v_old_status text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select s.*
  into v_target_shop
  from public.shops as s
  where s.id = p_target_shop_id
  for update;

  if v_target_shop.id is null then
    raise exception 'Shop not found';
  end if;

  if v_target_shop.owner_id <> auth.uid() then
    raise exception 'Only the shop owner can request lottery hosting access';
  end if;

  if v_target_shop.status <> 'verified' then
    raise exception 'Only verified shops can request lottery hosting access';
  end if;

  if v_target_shop.lottery_host_status = 'suspended' then
    raise exception 'Lottery hosting is suspended for this shop';
  end if;

  if v_target_shop.lottery_host_status = 'approved' then
    return v_target_shop;
  end if;

  v_old_status := v_target_shop.lottery_host_status;

  update public.shops as s
  set lottery_host_status = 'pending_review'
  where s.id = p_target_shop_id
  returning s.*
  into v_target_shop;

  raise notice 'Lottery host request status changed for shop %, old %, new %',
    v_target_shop.id, v_old_status, v_target_shop.lottery_host_status;

  perform public.notify_admins(
    'lottery_host_request',
    'New Lottery Host Request',
    coalesce(v_target_shop.name, 'A shop') || ' requested lottery hosting access.',
    'shop',
    v_target_shop.id,
    jsonb_build_object(
      'target_url', '/admin/lottery?tab=hosts',
      'shop_id', v_target_shop.id,
      'shop_name', v_target_shop.name,
      'owner_id', v_target_shop.owner_id,
      'request_type', 'lottery_host_access'
    ),
    'lottery_host_request'
  );

  return v_target_shop;
end;
$$;

drop function if exists public.review_lottery_host(uuid, text);

create or replace function public.review_lottery_host(
  p_target_shop_id uuid,
  p_host_action text
)
returns public.shops
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_target_shop public.shops%rowtype;
  v_old_status text;
  v_next_status text;
  v_notification_title text;
  v_notification_message text;
  v_notification_type text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can review lottery host access';
  end if;

  if p_host_action not in ('approve', 'reject', 'suspend') then
    raise exception 'Unsupported host action';
  end if;

  select s.*
  into v_target_shop
  from public.shops as s
  where s.id = p_target_shop_id
  for update;

  if v_target_shop.id is null then
    raise exception 'Shop not found';
  end if;

  v_old_status := v_target_shop.lottery_host_status;
  v_next_status := case p_host_action
    when 'approve' then 'approved'
    when 'reject' then 'not_eligible'
    when 'suspend' then 'suspended'
  end;

  update public.shops as s
  set lottery_host_status = v_next_status
  where s.id = p_target_shop_id
  returning s.*
  into v_target_shop;

  raise notice 'Lottery host review shop %, old %, new %, action %',
    v_target_shop.id, v_old_status, v_target_shop.lottery_host_status, p_host_action;

  if p_host_action = 'approve' then
    v_notification_type := 'lottery_host_approved';
    v_notification_title := 'Lottery hosting approved';
    v_notification_message := 'Your lottery hosting access has been approved.';
  elsif p_host_action = 'reject' then
    v_notification_type := 'lottery_host_rejected';
    v_notification_title := 'Lottery hosting request declined';
    v_notification_message := 'Your lottery hosting request was declined.';
  else
    v_notification_type := 'lottery_host_rejected';
    v_notification_title := 'Lottery hosting suspended';
    v_notification_message := 'Your lottery hosting access has been suspended.';
  end if;

  perform public.notify_profile(
    v_target_shop.owner_id,
    'shop_owner',
    v_notification_type,
    v_notification_title,
    v_notification_message,
    'shop',
    v_target_shop.id,
    jsonb_build_object(
      'target_url', '/shop/lottery',
      'shop_id', v_target_shop.id,
      'shop_name', v_target_shop.name,
      'lottery_host_status', v_target_shop.lottery_host_status
    ),
    'lottery_host_review:' || p_host_action || ':' || coalesce(v_target_shop.owner_id::text, 'no-owner') || ':' || v_target_shop.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISSMS')
  );

  return v_target_shop;
end;
$$;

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
    when 'request_changes' then 'draft'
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

create or replace function public.notify_admins_for_shop_lottery_submission()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_shop public.shops%rowtype;
begin
  if new.lottery_type <> 'shop_sponsored' or new.status <> 'pending_approval' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = new.status then
    return new;
  end if;

  select s.*
  into v_shop
  from public.shops as s
  where s.id = new.created_by_shop_id;

  perform public.notify_admins(
    'shop_lottery_submitted',
    'New Shop Lottery Request',
    coalesce(new.title, 'A shop lottery') || ' was submitted for approval.',
    'lottery',
    new.id,
    jsonb_build_object(
      'target_url', '/admin/lottery?tab=requests',
      'shop_id', v_shop.id,
      'shop_name', v_shop.name,
      'lottery_id', new.id,
      'lottery_title', new.title,
      'request_type', 'shop_lottery_approval'
    ),
    'shop_lottery_submitted'
  );

  return new;
end;
$$;

drop trigger if exists lotteries_notify_admins_for_shop_lottery_submission on public.lotteries;
create trigger lotteries_notify_admins_for_shop_lottery_submission
after insert or update of status
on public.lotteries
for each row
execute function public.notify_admins_for_shop_lottery_submission();

revoke execute on function public.request_lottery_host_access(uuid) from public;
grant execute on function public.request_lottery_host_access(uuid) to authenticated;

revoke execute on function public.review_lottery_host(uuid, text) from public;
grant execute on function public.review_lottery_host(uuid, text) to authenticated;

revoke execute on function public.review_shop_lottery(uuid, text, text) from public;
grant execute on function public.review_shop_lottery(uuid, text, text) to authenticated;
