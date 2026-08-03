create extension if not exists "uuid-ossp";

alter table public.shops
add column if not exists lottery_host_status text default 'not_eligible';

update public.shops
set lottery_host_status = 'not_eligible'
where lottery_host_status is null
   or lottery_host_status not in ('not_eligible', 'pending_review', 'approved', 'suspended');

alter table public.shops
alter column lottery_host_status set default 'not_eligible';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'shops_lottery_host_status_check'
      and conrelid = 'public.shops'::regclass
  ) then
    alter table public.shops drop constraint shops_lottery_host_status_check;
  end if;
end;
$$;

alter table public.shops
add constraint shops_lottery_host_status_check
check (lottery_host_status in ('not_eligible', 'pending_review', 'approved', 'suspended'));

alter table public.lotteries
add column if not exists created_by_shop_id uuid references public.shops(id) on delete set null;

alter table public.lotteries
add column if not exists lottery_type text default 'offerzone';

alter table public.lotteries
add column if not exists prize_value_eur numeric(10, 2);

alter table public.lotteries
add column if not exists cover_image text;

alter table public.lotteries
add column if not exists terms_conditions text;

alter table public.lotteries
add column if not exists admin_note text;

alter table public.lotteries
add column if not exists submitted_at timestamp with time zone;

alter table public.lotteries
add column if not exists approved_at timestamp with time zone;

alter table public.lotteries
add column if not exists approved_by uuid references public.profiles(id) on delete set null;

alter table public.lotteries
add column if not exists rejected_at timestamp with time zone;

alter table public.lotteries
add column if not exists featured_boost_until timestamp with time zone;

update public.lotteries
set lottery_type = 'offerzone'
where lottery_type is null
   or lottery_type not in ('offerzone', 'shop_sponsored');

alter table public.lotteries
alter column lottery_type set default 'offerzone';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'lotteries_type_check'
      and conrelid = 'public.lotteries'::regclass
  ) then
    alter table public.lotteries drop constraint lotteries_type_check;
  end if;
end;
$$;

alter table public.lotteries
add constraint lotteries_type_check
check (lottery_type in ('offerzone', 'shop_sponsored'));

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

update public.lotteries
set status = case
  when status = 'approved' and lottery_type = 'offerzone' then 'active'
  when status in ('upcoming', 'active', 'completed', 'cancelled', 'draft', 'pending_approval', 'approved', 'rejected') then status
  else 'upcoming'
end;

alter table public.lotteries
alter column status set default 'upcoming';

alter table public.lotteries
add constraint lotteries_status_check
check (status in ('upcoming', 'active', 'completed', 'cancelled', 'draft', 'pending_approval', 'approved', 'rejected'));

create index if not exists shops_lottery_host_status_idx
on public.shops(lottery_host_status);

create index if not exists lotteries_created_by_shop_id_idx
on public.lotteries(created_by_shop_id);

create index if not exists lotteries_lottery_type_status_idx
on public.lotteries(lottery_type, status);

create index if not exists lotteries_featured_boost_until_idx
on public.lotteries(featured_boost_until);

create index if not exists user_events_lottery_view_idx
on public.user_events(entity_id, created_at desc)
where event_type = 'lottery_view' and entity_type = 'lottery';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'user_events_event_type_check'
      and conrelid = 'public.user_events'::regclass
  ) then
    alter table public.user_events drop constraint user_events_event_type_check;
  end if;
end;
$$;

alter table public.user_events
add constraint user_events_event_type_check
check (
  event_type in (
    'search',
    'offer_view',
    'offer_click',
    'shop_view',
    'offer_save',
    'offer_unsave',
    'shop_follow',
    'shop_unfollow',
    'profile_view',
    'profile_update',
    'profile_avatar_update',
    'offer_report',
    'shop_report',
    'review_report',
    'claim_started',
    'shop_qr_scanned',
    'offer_claim',
    'offer_claim_view',
    'lottery_view'
  )
);

create or replace function public.notify_admins(
  notification_type text,
  notification_title text,
  notification_message text,
  notification_entity_type text,
  notification_entity_id uuid,
  notification_metadata jsonb default '{}'::jsonb,
  dedupe_prefix text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  admin_profile record;
begin
  for admin_profile in
    select id
    from public.profiles
    where role = 'admin'
  loop
    insert into public.notifications (
      recipient_id,
      recipient_role,
      type,
      title,
      message,
      entity_type,
      entity_id,
      dedupe_key,
      metadata
    )
    values (
      admin_profile.id,
      'admin',
      notification_type,
      notification_title,
      notification_message,
      notification_entity_type,
      notification_entity_id,
      case
        when dedupe_prefix is null then null
        else dedupe_prefix || ':' || admin_profile.id || ':' || notification_entity_id::text
      end,
      notification_metadata
    )
    on conflict (dedupe_key) do nothing;
  end loop;
end;
$$;

create or replace function public.notify_profile(
  target_profile_id uuid,
  target_role text,
  notification_type text,
  notification_title text,
  notification_message text,
  notification_entity_type text,
  notification_entity_id uuid,
  notification_metadata jsonb default '{}'::jsonb,
  dedupe_key text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if target_profile_id is null then
    return;
  end if;

  insert into public.notifications (
    recipient_id,
    recipient_role,
    type,
    title,
    message,
    entity_type,
    entity_id,
    dedupe_key,
    metadata
  )
  values (
    target_profile_id,
    target_role,
    notification_type,
    notification_title,
    notification_message,
    notification_entity_type,
    notification_entity_id,
    dedupe_key,
    notification_metadata
  )
  on conflict (dedupe_key) do nothing;
end;
$$;

create or replace function public.request_lottery_host_access(target_shop_id uuid)
returns public.shops
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target_shop public.shops%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select *
  into target_shop
  from public.shops
  where id = target_shop_id
  for update;

  if target_shop.id is null then
    raise exception 'Shop not found';
  end if;

  if target_shop.owner_id <> auth.uid() then
    raise exception 'Only the shop owner can request lottery hosting access';
  end if;

  if target_shop.status <> 'verified' then
    raise exception 'Only verified shops can request lottery hosting access';
  end if;

  if target_shop.lottery_host_status = 'suspended' then
    raise exception 'Lottery hosting is suspended for this shop';
  end if;

  if target_shop.lottery_host_status = 'approved' then
    return target_shop;
  end if;

  update public.shops
  set lottery_host_status = 'pending_review'
  where id = target_shop_id
  returning *
  into target_shop;

  perform public.notify_admins(
    'lottery_host_request',
    'New Lottery Host Request',
    coalesce(target_shop.name, 'A shop') || ' requested lottery hosting access.',
    'shop',
    target_shop.id,
    jsonb_build_object('shop_name', target_shop.name, 'owner_id', target_shop.owner_id),
    'lottery_host_request'
  );

  return target_shop;
end;
$$;

create or replace function public.review_lottery_host(
  target_shop_id uuid,
  host_action text
)
returns public.shops
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target_shop public.shops%rowtype;
  next_status text;
  notification_title text;
  notification_message text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can review lottery host access';
  end if;

  if host_action not in ('approve', 'reject', 'suspend') then
    raise exception 'Unsupported host action';
  end if;

  next_status := case host_action
    when 'approve' then 'approved'
    when 'reject' then 'not_eligible'
    when 'suspend' then 'suspended'
  end;

  update public.shops
  set lottery_host_status = next_status
  where id = target_shop_id
  returning *
  into target_shop;

  if target_shop.id is null then
    raise exception 'Shop not found';
  end if;

  if host_action = 'approve' then
    notification_title := 'Lottery hosting approved';
    notification_message := 'Your lottery hosting access has been approved.';
  elsif host_action = 'reject' then
    notification_title := 'Lottery hosting request declined';
    notification_message := 'Your lottery hosting request was declined.';
  else
    notification_title := 'Lottery hosting suspended';
    notification_message := 'Your lottery hosting access has been suspended.';
  end if;

  perform public.notify_profile(
    target_shop.owner_id,
    'shop_owner',
    case when host_action = 'approve' then 'lottery_host_approved' else 'lottery_host_rejected' end,
    notification_title,
    notification_message,
    'shop',
    target_shop.id,
    jsonb_build_object('shop_name', target_shop.name, 'lottery_host_status', target_shop.lottery_host_status),
    'lottery_host_' || host_action || ':' || target_shop.owner_id::text || ':' || target_shop.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS')
  );

  return target_shop;
end;
$$;

create or replace function public.review_shop_lottery(
  target_lottery_id uuid,
  review_action text,
  review_note text default null
)
returns public.lotteries
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target_lottery public.lotteries%rowtype;
  target_shop public.shops%rowtype;
  next_status text;
  notification_title text;
  notification_message text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can review shop lotteries';
  end if;

  if review_action not in ('approve', 'reject', 'request_changes') then
    raise exception 'Unsupported lottery review action';
  end if;

  select *
  into target_lottery
  from public.lotteries
  where id = target_lottery_id
    and lottery_type = 'shop_sponsored'
  for update;

  if target_lottery.id is null then
    raise exception 'Shop lottery not found';
  end if;

  select *
  into target_shop
  from public.shops
  where id = target_lottery.created_by_shop_id;

  next_status := case review_action
    when 'approve' then 'approved'
    when 'reject' then 'rejected'
    when 'request_changes' then 'draft'
  end;

  update public.lotteries
  set
    status = next_status,
    admin_note = nullif(btrim(review_note), ''),
    approved_at = case when review_action = 'approve' then now() else approved_at end,
    approved_by = case when review_action = 'approve' then auth.uid() else approved_by end,
    rejected_at = case when review_action = 'reject' then now() else rejected_at end,
    featured_boost_until = case when review_action = 'approve' then now() + interval '7 days' else featured_boost_until end
  where id = target_lottery_id
  returning *
  into target_lottery;

  if review_action = 'approve' then
    notification_title := 'Lottery approved';
    notification_message := coalesce(target_lottery.title, 'Your lottery') || ' is now public.';
  elsif review_action = 'reject' then
    notification_title := 'Lottery rejected';
    notification_message := coalesce(target_lottery.title, 'Your lottery') || ' was rejected.';
  else
    notification_title := 'Lottery requires changes';
    notification_message := coalesce(target_lottery.title, 'Your lottery') || ' needs changes before approval.';
  end if;

  perform public.notify_profile(
    target_shop.owner_id,
    'shop_owner',
    case
      when review_action = 'approve' then 'shop_lottery_approved'
      when review_action = 'reject' then 'shop_lottery_rejected'
      else 'shop_lottery_changes_requested'
    end,
    notification_title,
    notification_message,
    'lottery',
    target_lottery.id,
    jsonb_build_object(
      'shop_id', target_shop.id,
      'shop_name', target_shop.name,
      'lottery_title', target_lottery.title,
      'admin_note', target_lottery.admin_note
    ),
    'shop_lottery_review:' || review_action || ':' || target_lottery.id::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS')
  );

  return target_lottery;
end;
$$;

drop policy if exists "Users can view public lotteries" on public.lotteries;
create policy "Users can view public lotteries"
on public.lotteries
for select
using (
  status in ('upcoming', 'active', 'completed')
  or (
    lottery_type = 'shop_sponsored'
    and status in ('approved', 'completed')
  )
);

drop policy if exists "Public can view active lotteries" on public.lotteries;
create policy "Public can view active lotteries"
on public.lotteries
for select
using (
  status in ('upcoming', 'active', 'completed')
  or (
    lottery_type = 'shop_sponsored'
    and status in ('approved', 'completed')
  )
);

drop policy if exists "Shop owners can view own shop lotteries" on public.lotteries;
create policy "Shop owners can view own shop lotteries"
on public.lotteries
for select
to authenticated
using (
  exists (
    select 1
    from public.shops
    where shops.id = lotteries.created_by_shop_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Approved lottery hosts can create own shop lotteries" on public.lotteries;
create policy "Approved lottery hosts can create own shop lotteries"
on public.lotteries
for insert
to authenticated
with check (
  lottery_type = 'shop_sponsored'
  and status in ('draft', 'pending_approval')
  and exists (
    select 1
    from public.shops
    where shops.id = lotteries.created_by_shop_id
      and shops.owner_id = auth.uid()
      and shops.status = 'verified'
      and shops.lottery_host_status = 'approved'
  )
);

drop policy if exists "Approved lottery hosts can edit own unapproved shop lotteries" on public.lotteries;
create policy "Approved lottery hosts can edit own unapproved shop lotteries"
on public.lotteries
for update
to authenticated
using (
  lottery_type = 'shop_sponsored'
  and status in ('draft', 'rejected')
  and exists (
    select 1
    from public.shops
    where shops.id = lotteries.created_by_shop_id
      and shops.owner_id = auth.uid()
      and shops.lottery_host_status = 'approved'
  )
)
with check (
  lottery_type = 'shop_sponsored'
  and status in ('draft', 'pending_approval')
  and exists (
    select 1
    from public.shops
    where shops.id = lotteries.created_by_shop_id
      and shops.owner_id = auth.uid()
      and shops.lottery_host_status = 'approved'
  )
);

drop policy if exists "Shop owners can view own shop lottery entries" on public.lottery_entries;
create policy "Shop owners can view own shop lottery entries"
on public.lottery_entries
for select
to authenticated
using (
  exists (
    select 1
    from public.lotteries
    join public.shops on shops.id = lotteries.created_by_shop_id
    where lotteries.id = lottery_entries.lottery_id
      and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Shop owners can view own shop lottery events" on public.user_events;
create policy "Shop owners can view own shop lottery events"
on public.user_events
for select
to authenticated
using (
  event_type = 'lottery_view'
  and entity_type = 'lottery'
  and exists (
    select 1
    from public.lotteries
    join public.shops on shops.id = lotteries.created_by_shop_id
    where lotteries.id = user_events.entity_id
      and shops.owner_id = auth.uid()
  )
);

drop function if exists public.spend_points_for_lottery_entry(uuid, uuid, integer, text);

create or replace function public.spend_points_for_lottery_entry(
  p_user_id uuid,
  p_lottery_id uuid,
  p_entry_cost integer default null,
  p_requested_entry_code text default null
)
returns table (
  entry_id uuid,
  lottery_id uuid,
  user_id uuid,
  points_spent integer,
  entry_code text,
  status text,
  created_at timestamp with time zone,
  balance integer,
  lifetime_earned integer,
  lifetime_spent integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  current_points public.user_points%rowtype;
  target_lottery public.lotteries%rowtype;
  new_entry public.lottery_entries%rowtype;
  entry_cost integer;
  final_entry_code text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id is null then
    raise exception 'User ID is required';
  end if;

  if p_lottery_id is null then
    raise exception 'Reward draw ID is required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to enter a reward draw for another user';
  end if;

  select *
  into target_lottery
  from public.lotteries
  where id = p_lottery_id
    and (
      status = 'active'
      or (lottery_type = 'shop_sponsored' and status = 'approved')
    );

  if target_lottery.id is null then
    raise exception 'No active reward draw right now.';
  end if;

  entry_cost := coalesce(nullif(p_entry_cost, 0), coalesce(target_lottery.entry_cost_points, 100), 100);

  if entry_cost <= 0 then
    raise exception 'Entry cost must be positive';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (v_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;

  select *
  into current_points
  from public.user_points up
  where up.user_id = v_user_id
  for update;

  if current_points.balance < entry_cost then
    raise exception 'You need % points to enter this reward draw.', entry_cost;
  end if;

  final_entry_code := coalesce(nullif(btrim(p_requested_entry_code), ''), public.generate_lottery_entry_code());

  loop
    begin
      insert into public.lottery_entries (
        lottery_id,
        user_id,
        points_spent,
        entry_code,
        status
      )
      values (
        p_lottery_id,
        v_user_id,
        entry_cost,
        final_entry_code,
        'active'
      )
      returning *
      into new_entry;

      exit;
    exception when unique_violation then
      final_entry_code := public.generate_lottery_entry_code();
    end;
  end loop;

  update public.user_points up
  set
    balance = up.balance - entry_cost,
    lifetime_spent = up.lifetime_spent + entry_cost
  where up.user_id = v_user_id
  returning *
  into current_points;

  insert into public.points_history (
    user_id,
    points,
    transaction_type,
    source_type,
    source_id,
    title,
    description,
    balance_after,
    metadata
  )
  values (
    v_user_id,
    -entry_cost,
    'spend',
    'lottery_entry',
    new_entry.id,
    'Reward draw entry',
    'You used ' || entry_cost::text || ' points to enter a reward draw.',
    current_points.balance,
    jsonb_build_object(
      'lottery_id', p_lottery_id,
      'entry_code', new_entry.entry_code,
      'lottery_type', target_lottery.lottery_type,
      'created_by_shop_id', target_lottery.created_by_shop_id
    )
  );

  return query
  select
    new_entry.id,
    new_entry.lottery_id,
    new_entry.user_id,
    new_entry.points_spent,
    new_entry.entry_code,
    new_entry.status,
    new_entry.created_at,
    current_points.balance,
    current_points.lifetime_earned,
    current_points.lifetime_spent;
end;
$$;

drop function if exists public.run_reward_draw(uuid, uuid);

create or replace function public.run_reward_draw(
  p_lottery_id uuid,
  p_admin_user_id uuid default auth.uid()
)
returns table (
  lottery_id uuid,
  winner_user_id uuid,
  winner_entry_id uuid,
  winner_entry_code text,
  winner_name text,
  winner_email text,
  total_entries integer,
  random_index integer,
  draw_completed_at timestamp with time zone,
  draw_audit jsonb
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  admin_user_id uuid := coalesce(p_admin_user_id, auth.uid());
  target_lottery public.lotteries%rowtype;
  entry_ids uuid[];
  winning_entry public.lottery_entries%rowtype;
  selected_index integer;
  total_count integer;
  started_at timestamp with time zone;
  completed_at timestamp with time zone;
  audit_payload jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_lottery_id is null then
    raise exception 'Reward draw ID is required';
  end if;

  if admin_user_id <> auth.uid() then
    raise exception 'Admin user mismatch';
  end if;

  if not public.is_admin() then
    raise exception 'Only admins can run reward draws';
  end if;

  select *
  into target_lottery
  from public.lotteries
  where id = p_lottery_id
  for update;

  if target_lottery.id is null then
    raise exception 'Reward draw not found';
  end if;

  if not (
    target_lottery.status = 'active'
    or (target_lottery.lottery_type = 'shop_sponsored' and target_lottery.status = 'approved')
  ) then
    raise exception 'Only active or approved reward draws can be run';
  end if;

  if target_lottery.draw_status in ('running', 'completed') then
    raise exception 'This draw has already been completed.';
  end if;

  if exists (
    select 1
    from public.lottery_draw_results
    where lottery_draw_results.lottery_id = p_lottery_id
  ) then
    raise exception 'This draw has already been completed.';
  end if;

  select array_agg(id order by created_at asc, id asc), count(*)::integer
  into entry_ids, total_count
  from public.lottery_entries
  where lottery_entries.lottery_id = p_lottery_id
    and lottery_entries.status = 'active';

  if total_count is null or total_count = 0 then
    raise exception 'No entries available for this draw.';
  end if;

  started_at := now();

  update public.lotteries
  set
    draw_status = 'running',
    draw_started_at = started_at,
    algorithm_version = 'v1_equal_random'
  where id = p_lottery_id;

  update public.lottery_entries
  set locked_at = started_at
  where lottery_entries.lottery_id = p_lottery_id
    and lottery_entries.status = 'active';

  selected_index := public.secure_random_int(total_count);

  select *
  into winning_entry
  from public.lottery_entries
  where id = entry_ids[selected_index + 1];

  completed_at := now();

  audit_payload := jsonb_build_object(
    'algorithm', 'v1_equal_random',
    'total_entries', total_count,
    'entry_pool_sorted_by', 'created_at_asc_id_asc',
    'random_index', selected_index,
    'winner_entry_id', winning_entry.id,
    'winner_user_id', winning_entry.user_id,
    'draw_started_at', started_at,
    'draw_completed_at', completed_at,
    'admin_user_id', admin_user_id,
    'lottery_type', target_lottery.lottery_type,
    'created_by_shop_id', target_lottery.created_by_shop_id,
    'note', 'Every active entry had equal chance.'
  );

  update public.lottery_entries
  set
    status = 'winner',
    draw_result = 'winner'
  where id = winning_entry.id;

  update public.lottery_entries
  set
    status = 'not_selected',
    draw_result = 'not_selected'
  where lottery_entries.lottery_id = p_lottery_id
    and lottery_entries.id <> winning_entry.id
    and lottery_entries.status = 'active';

  update public.lotteries
  set
    status = 'completed',
    draw_status = 'completed',
    winner_user_id = winning_entry.user_id,
    winner_entry_id = winning_entry.id,
    draw_completed_at = completed_at,
    draw_audit = audit_payload,
    algorithm_version = 'v1_equal_random'
  where id = p_lottery_id;

  insert into public.lottery_draw_results (
    lottery_id,
    winner_user_id,
    winner_entry_id,
    total_entries,
    algorithm_version,
    random_index,
    random_source,
    draw_audit,
    created_by
  )
  values (
    p_lottery_id,
    winning_entry.user_id,
    winning_entry.id,
    total_count,
    'v1_equal_random',
    selected_index,
    'pgcrypto_gen_random_bytes_rejection_sampling',
    audit_payload,
    admin_user_id
  );

  return query
  select
    p_lottery_id,
    winning_entry.user_id,
    winning_entry.id,
    winning_entry.entry_code,
    profiles.full_name,
    profiles.email,
    total_count,
    selected_index,
    completed_at,
    audit_payload
  from public.profiles
  where profiles.id = winning_entry.user_id;
exception
  when others then
    if p_lottery_id is not null then
      update public.lotteries
      set draw_status = 'failed'
      where id = p_lottery_id
        and draw_status = 'running';
    end if;
    raise;
end;
$$;

revoke execute on function public.request_lottery_host_access(uuid) from public;
grant execute on function public.request_lottery_host_access(uuid) to authenticated;

revoke execute on function public.review_lottery_host(uuid, text) from public;
grant execute on function public.review_lottery_host(uuid, text) to authenticated;

revoke execute on function public.review_shop_lottery(uuid, text, text) from public;
grant execute on function public.review_shop_lottery(uuid, text, text) to authenticated;
