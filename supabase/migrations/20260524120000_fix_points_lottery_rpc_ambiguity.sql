create extension if not exists "uuid-ossp";
create extension if not exists pgcrypto;

drop function if exists public.ensure_user_points(uuid);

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
  on conflict (user_id) do nothing;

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

drop function if exists public.sync_membership_tier(uuid);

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
  on conflict (user_id) do nothing;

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
  v_index integer;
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
end;
$$;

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
  on conflict (user_id) do nothing;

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
  v_admin_user_id uuid := coalesce(p_admin_user_id, auth.uid());
  v_lottery public.lotteries%rowtype;
  v_entry_ids uuid[];
  v_winning_entry public.lottery_entries%rowtype;
  v_selected_index integer;
  v_total_count integer;
  v_started_at timestamp with time zone;
  v_completed_at timestamp with time zone;
  v_audit_payload jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_lottery_id is null then
    raise exception 'Reward draw ID is required';
  end if;

  if v_admin_user_id <> auth.uid() then
    raise exception 'Admin user mismatch';
  end if;

  if not public.is_admin() then
    raise exception 'Only admins can run reward draws';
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
    raise exception 'Only active reward draws can be run';
  end if;

  if v_lottery.draw_status in ('running', 'completed') then
    raise exception 'This draw has already been completed.';
  end if;

  if exists (
    select 1
    from public.lottery_draw_results ldr
    where ldr.lottery_id = p_lottery_id
  ) then
    raise exception 'This draw has already been completed.';
  end if;

  select array_agg(le.id order by le.created_at asc, le.id asc), count(*)::integer
  into v_entry_ids, v_total_count
  from public.lottery_entries le
  where le.lottery_id = p_lottery_id
    and le.status = 'active';

  if v_total_count is null or v_total_count = 0 then
    raise exception 'No entries available for this draw.';
  end if;

  v_started_at := now();

  update public.lotteries l
  set
    draw_status = 'running',
    draw_started_at = v_started_at,
    algorithm_version = 'v1_equal_random'
  where l.id = p_lottery_id;

  update public.lottery_entries le
  set locked_at = v_started_at
  where le.lottery_id = p_lottery_id
    and le.status = 'active';

  v_selected_index := public.secure_random_int(v_total_count);

  select le.*
  into v_winning_entry
  from public.lottery_entries le
  where le.id = v_entry_ids[v_selected_index + 1];

  v_completed_at := now();

  v_audit_payload := jsonb_build_object(
    'algorithm', 'v1_equal_random',
    'total_entries', v_total_count,
    'entry_pool_sorted_by', 'created_at_asc_id_asc',
    'random_index', v_selected_index,
    'winner_entry_id', v_winning_entry.id,
    'winner_user_id', v_winning_entry.user_id,
    'draw_started_at', v_started_at,
    'draw_completed_at', v_completed_at,
    'admin_user_id', v_admin_user_id,
    'note', 'Every active entry had equal chance.'
  );

  update public.lottery_entries le
  set
    status = 'winner',
    draw_result = 'winner'
  where le.id = v_winning_entry.id;

  update public.lottery_entries le
  set
    status = 'not_selected',
    draw_result = 'not_selected'
  where le.lottery_id = p_lottery_id
    and le.id <> v_winning_entry.id
    and le.status = 'active';

  update public.lotteries l
  set
    status = 'completed',
    draw_status = 'completed',
    winner_user_id = v_winning_entry.user_id,
    winner_entry_id = v_winning_entry.id,
    draw_completed_at = v_completed_at,
    draw_audit = v_audit_payload,
    algorithm_version = 'v1_equal_random'
  where l.id = p_lottery_id;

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
    v_winning_entry.user_id,
    v_winning_entry.id,
    v_total_count,
    'v1_equal_random',
    v_selected_index,
    'pgcrypto_gen_random_bytes_rejection_sampling',
    v_audit_payload,
    v_admin_user_id
  );

  return query
  select
    p_lottery_id,
    v_winning_entry.user_id,
    v_winning_entry.id,
    v_winning_entry.entry_code,
    p.full_name,
    p.email,
    v_total_count,
    v_selected_index,
    v_completed_at,
    v_audit_payload
  from public.profiles p
  where p.id = v_winning_entry.user_id;
exception
  when others then
    if p_lottery_id is not null then
      update public.lotteries l
      set draw_status = 'failed'
      where l.id = p_lottery_id
        and l.draw_status = 'running';
    end if;
    raise;
end;
$$;

revoke execute on function public.run_reward_draw(uuid, uuid) from public;
grant execute on function public.run_reward_draw(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
