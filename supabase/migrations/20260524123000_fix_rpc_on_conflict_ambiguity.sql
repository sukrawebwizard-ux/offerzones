create or replace function public.ensure_user_points(p_user_id uuid default auth.uid())
returns table (
  id uuid,
  user_id uuid,
  balance integer,
  lifetime_earned integer,
  lifetime_spent integer,
  created_at timestamp with time zone,
  updated_at timestamp with time zone
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_points public.user_points%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id is null then
    raise exception 'User ID is required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to ensure points for another user';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
  ) then
    raise exception 'User profile not found';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (v_user_id, 0, 0, 0)
  on conflict on constraint user_points_user_id_key do nothing;

  select up.*
  into v_points
  from public.user_points up
  where up.user_id = v_user_id;

  if v_points.user_id is null then
    raise exception 'User points row missing and could not be created';
  end if;

  return query
  select
    up.id,
    up.user_id,
    up.balance,
    up.lifetime_earned,
    up.lifetime_spent,
    up.created_at,
    up.updated_at
  from public.user_points up
  where up.user_id = v_user_id;
end;
$$;

revoke execute on function public.ensure_user_points(uuid) from public;
grant execute on function public.ensure_user_points(uuid) to authenticated;

create or replace function public.sync_membership_tier(p_user_id uuid default auth.uid())
returns table (
  user_id uuid,
  membership_tier text,
  lifetime_earned integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_earned integer := 0;
  v_calculated_tier text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id is null then
    raise exception 'User ID is required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to sync tier for another user';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
  ) then
    raise exception 'User profile not found';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (v_user_id, 0, 0, 0)
  on conflict on constraint user_points_user_id_key do nothing;

  select coalesce(up.lifetime_earned, 0)
  into v_earned
  from public.user_points up
  where up.user_id = v_user_id;

  if v_earned is null then
    raise exception 'User points row missing and could not be created';
  end if;

  v_calculated_tier := public.membership_tier_for_points(v_earned);

  update public.profiles p
  set membership_tier = v_calculated_tier
  where p.id = v_user_id
    and coalesce(p.membership_tier, '') <> v_calculated_tier;

  return query
  select v_user_id, v_calculated_tier, v_earned;
end;
$$;

revoke execute on function public.sync_membership_tier(uuid) from public;
grant execute on function public.sync_membership_tier(uuid) to authenticated;

create or replace function public.generate_lottery_entry_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := 'OZ-DRAW-';

    for v_index in 1..5 loop
      v_code := v_code || substr(v_alphabet, floor(random() * length(v_alphabet) + 1)::integer, 1);
    end loop;

    if not exists (
      select 1
      from public.lottery_entries le
      where le.entry_code = v_code
    ) then
      return v_code;
    end if;
  end loop;

  raise exception 'Unable to generate reward draw entry code';
end;
$$;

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
  v_lottery public.lotteries%rowtype;
  v_points public.user_points%rowtype;
  v_entry public.lottery_entries%rowtype;
  v_entry_cost integer;
  v_entry_code text;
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

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
  ) then
    raise exception 'User profile not found';
  end if;

  select l.*
  into v_lottery
  from public.lotteries l
  where l.id = p_lottery_id
  for update;

  if v_lottery.id is null then
    raise exception 'Reward draw not found';
  end if;

  if v_lottery.status <> 'active' then
    raise exception 'This reward draw is not active';
  end if;

  v_entry_cost := coalesce(nullif(p_entry_cost, 0), v_lottery.entry_cost_points, 100);

  if v_entry_cost is null or v_entry_cost <= 0 then
    raise exception 'Invalid entry cost';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (v_user_id, 0, 0, 0)
  on conflict on constraint user_points_user_id_key do nothing;

  select up.*
  into v_points
  from public.user_points up
  where up.user_id = v_user_id
  for update;

  if v_points.user_id is null then
    raise exception 'User points row missing and could not be created';
  end if;

  if v_points.balance < v_entry_cost then
    raise exception 'You need % points to enter this reward draw.', v_entry_cost;
  end if;

  v_entry_code := coalesce(nullif(btrim(p_requested_entry_code), ''), public.generate_lottery_entry_code());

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
        v_entry_cost,
        v_entry_code,
        'active'
      )
      returning *
      into v_entry;

      exit;
    exception when unique_violation then
      v_entry_code := public.generate_lottery_entry_code();
    end;
  end loop;

  update public.user_points up
  set
    balance = up.balance - v_entry_cost,
    lifetime_spent = up.lifetime_spent + v_entry_cost
  where up.user_id = v_user_id
    and up.balance >= v_entry_cost
  returning up.*
  into v_points;

  if v_points.user_id is null then
    raise exception 'Insufficient points';
  end if;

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
    -v_entry_cost,
    'spend',
    'lottery_entry',
    v_entry.id,
    'Reward draw entry',
    'You used ' || v_entry_cost::text || ' points to enter a reward draw.',
    v_points.balance,
    jsonb_build_object(
      'lottery_id', p_lottery_id,
      'entry_code', v_entry.entry_code
    )
  );

  return query
  select
    v_entry.id,
    v_entry.lottery_id,
    v_entry.user_id,
    v_entry.points_spent,
    v_entry.entry_code,
    v_entry.status,
    v_entry.created_at,
    v_points.balance,
    v_points.lifetime_earned,
    v_points.lifetime_spent;
end;
$$;

revoke execute on function public.spend_points_for_lottery_entry(uuid, uuid, integer, text) from public;
grant execute on function public.spend_points_for_lottery_entry(uuid, uuid, integer, text) to authenticated;

create or replace function public.award_user_points(
  target_user_id uuid,
  award_points integer,
  award_source_type text,
  award_source_id uuid,
  award_title text,
  award_description text default null,
  award_metadata jsonb default '{}'::jsonb
)
returns table (
  awarded boolean,
  user_id uuid,
  balance integer,
  lifetime_earned integer,
  lifetime_spent integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := coalesce(target_user_id, auth.uid());
  v_points public.user_points%rowtype;
  v_next_balance integer;
  v_next_tier text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to award points for another user';
  end if;

  if award_points is null or award_points <= 0 then
    raise exception 'Award points must be positive';
  end if;

  if award_source_type not in ('offer_claim', 'review', 'follow_shop', 'profile_completion') then
    raise exception 'Unsupported points source type';
  end if;

  if award_source_id is null then
    raise exception 'Award source ID is required';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
  ) then
    raise exception 'User profile not found';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (v_user_id, 0, 0, 0)
  on conflict on constraint user_points_user_id_key do nothing;

  select up.*
  into v_points
  from public.user_points up
  where up.user_id = v_user_id
  for update;

  if v_points.user_id is null then
    raise exception 'User points row missing and could not be created';
  end if;

  if exists (
    select 1
    from public.points_history ph
    where ph.user_id = v_user_id
      and ph.source_type = award_source_type
      and ph.source_id = award_source_id
      and ph.transaction_type = 'earn'
  ) then
    return query
    select
      false,
      v_points.user_id,
      v_points.balance,
      v_points.lifetime_earned,
      v_points.lifetime_spent;
    return;
  end if;

  v_next_balance := v_points.balance + award_points;

  update public.user_points up
  set
    balance = v_next_balance,
    lifetime_earned = up.lifetime_earned + award_points
  where up.user_id = v_user_id
  returning up.*
  into v_points;

  v_next_tier := public.membership_tier_for_points(v_points.lifetime_earned);

  update public.profiles p
  set membership_tier = v_next_tier
  where p.id = v_user_id
    and coalesce(p.membership_tier, '') <> v_next_tier;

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
    award_points,
    'earn',
    award_source_type,
    award_source_id,
    award_title,
    award_description,
    v_next_balance,
    coalesce(award_metadata, '{}'::jsonb)
  );

  return query
  select
    true,
    v_points.user_id,
    v_points.balance,
    v_points.lifetime_earned,
    v_points.lifetime_spent;
end;
$$;

revoke execute on function public.award_user_points(uuid, integer, text, uuid, text, text, jsonb) from public;
grant execute on function public.award_user_points(uuid, integer, text, uuid, text, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
