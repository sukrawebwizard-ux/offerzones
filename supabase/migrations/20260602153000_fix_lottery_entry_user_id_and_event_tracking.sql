do $$
begin
  if exists (
    select 1
    from pg_constraint as c
    where c.conname = 'user_events_entity_type_check'
      and c.conrelid = 'public.user_events'::regclass
  ) then
    alter table public.user_events drop constraint user_events_entity_type_check;
  end if;
end;
$$;

alter table public.user_events
add constraint user_events_entity_type_check
check (
  entity_type is null
  or entity_type in (
    'offer',
    'shop',
    'search',
    'review',
    'user',
    'profile',
    'notification',
    'report',
    'lottery',
    'reward_draw'
  )
);

do $$
begin
  if exists (
    select 1
    from pg_constraint as c
    where c.conname = 'user_events_event_type_check'
      and c.conrelid = 'public.user_events'::regclass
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
    'lottery_view',
    'reward_draw_view',
    'lottery_entry',
    'lottery_entry_purchase'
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
set search_path = public, extensions
as $$
declare
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_lottery_id uuid := p_lottery_id;
  v_lottery_status text;
  v_lottery_type text;
  v_lottery_entry_cost integer;
  v_entry_cost integer;
  v_entry_id uuid;
  v_entry_code text;
  v_entry_status text;
  v_entry_created_at timestamp with time zone;
  v_current_balance integer;
  v_balance_after integer;
  v_lifetime_earned integer;
  v_lifetime_spent integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id is null then
    raise exception 'User ID is required';
  end if;

  if v_lottery_id is null then
    raise exception 'Reward draw ID is required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to enter a reward draw for another user';
  end if;

  if not exists (
    select 1
    from public.profiles as p
    where p.id = v_user_id
  ) then
    raise exception 'User profile not found';
  end if;

  select
    l.status,
    l.lottery_type,
    l.entry_cost_points
  into
    v_lottery_status,
    v_lottery_type,
    v_lottery_entry_cost
  from public.lotteries as l
  where l.id = v_lottery_id
  for update;

  if v_lottery_status is null then
    raise exception 'Reward draw not found';
  end if;

  if v_lottery_status not in ('active', 'approved') then
    raise exception 'This reward draw is not active.';
  end if;

  v_entry_cost := coalesce(nullif(p_entry_cost, 0), v_lottery_entry_cost, 100);

  if v_entry_cost is null or v_entry_cost <= 0 then
    raise exception 'Invalid entry cost';
  end if;

  begin
    insert into public.user_points (
      user_id,
      balance,
      lifetime_earned,
      lifetime_spent
    )
    select
      v_user_id,
      0,
      0,
      0
    where not exists (
      select 1
      from public.user_points as up_existing
      where up_existing.user_id = v_user_id
    );
  exception when unique_violation then
    null;
  end;

  select up_check.balance
  into v_current_balance
  from public.user_points as up_check
  where up_check.user_id = v_user_id
  for update;

  if v_current_balance is null or v_current_balance < v_entry_cost then
    raise exception 'You need % points to enter this reward draw.', v_entry_cost;
  end if;

  v_entry_code := coalesce(nullif(btrim(p_requested_entry_code), ''), public.generate_lottery_entry_code());

  loop
    begin
      insert into public.lottery_entries as le (
        lottery_id,
        user_id,
        points_spent,
        entry_code,
        status,
        draw_result
      )
      values (
        v_lottery_id,
        v_user_id,
        v_entry_cost,
        v_entry_code,
        'active',
        'pending'
      )
      returning
        le.id,
        le.entry_code,
        le.status,
        le.created_at
      into
        v_entry_id,
        v_entry_code,
        v_entry_status,
        v_entry_created_at;

      exit;
    exception when unique_violation then
      v_entry_code := public.generate_lottery_entry_code();
    end;
  end loop;

  update public.user_points as up
  set
    balance = up.balance - v_entry_cost,
    lifetime_spent = up.lifetime_spent + v_entry_cost,
    updated_at = now()
  where up.user_id = v_user_id
    and up.balance >= v_entry_cost
  returning
    up.balance,
    up.lifetime_earned,
    up.lifetime_spent
  into
    v_balance_after,
    v_lifetime_earned,
    v_lifetime_spent;

  if v_balance_after is null then
    delete from public.lottery_entries as le_rollback
    where le_rollback.id = v_entry_id;

    raise exception 'Insufficient points';
  end if;

  insert into public.points_history as ph (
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
    -v_entry_cost,
    'spend',
    'lottery_entry',
    v_entry_id,
    'Reward draw entry',
    'You used ' || v_entry_cost::text || ' points to enter a reward draw.',
    v_balance_after,
    jsonb_build_object(
      'lottery_id', v_lottery_id,
      'entry_code', v_entry_code,
      'lottery_type', v_lottery_type
    )
  );

  return query
  select
    v_entry_id,
    v_lottery_id,
    v_user_id,
    v_entry_cost,
    v_entry_code,
    v_entry_status,
    v_entry_created_at,
    v_balance_after,
    v_lifetime_earned,
    v_lifetime_spent;
end;
$$;

revoke execute on function public.spend_points_for_lottery_entry(uuid, uuid, integer, text) from public;
grant execute on function public.spend_points_for_lottery_entry(uuid, uuid, integer, text) to authenticated;
