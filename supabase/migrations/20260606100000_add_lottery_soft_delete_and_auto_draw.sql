alter table public.lotteries
add column if not exists deleted_at timestamp with time zone;

alter table public.lotteries
add column if not exists deleted_by uuid references public.profiles(id) on delete set null;

alter table public.lotteries
add column if not exists delete_reason text;

create index if not exists lotteries_deleted_at_idx
on public.lotteries(deleted_at);

drop policy if exists "Users can view public lotteries" on public.lotteries;
create policy "Users can view public lotteries"
on public.lotteries
for select
using (
  deleted_at is null
  and (
    (
      coalesce(lottery_type, 'offerzone') = 'offerzone'
      and status in ('active', 'completed')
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
      and status in ('active', 'completed')
    )
    or (
      lottery_type = 'shop_sponsored'
      and status in ('approved', 'completed')
    )
  )
);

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
      and lotteries.deleted_at is null
      and coalesce(lotteries.winner_published, true) = true
  )
);

create or replace function public.soft_delete_lottery(
  p_lottery_id uuid,
  p_delete_reason text default null
)
returns public.lotteries
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target_lottery public.lotteries%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Only admins can delete reward draws';
  end if;

  select *
  into target_lottery
  from public.lotteries
  where id = p_lottery_id
  for update;

  if target_lottery.id is null then
    raise exception 'Reward draw not found';
  end if;

  if target_lottery.status = 'completed' or target_lottery.draw_status = 'completed' then
    raise exception 'Completed reward draws cannot be deleted.';
  end if;

  update public.lotteries
  set
    deleted_at = coalesce(deleted_at, now()),
    deleted_by = auth.uid(),
    delete_reason = nullif(btrim(p_delete_reason), ''),
    status = 'cancelled'
  where id = p_lottery_id
  returning * into target_lottery;

  return target_lottery;
end;
$$;

revoke execute on function public.soft_delete_lottery(uuid, text) from public;
grant execute on function public.soft_delete_lottery(uuid, text) to authenticated;

create or replace function public.auto_run_due_reward_draws()
returns table (
  processed_count integer,
  completed_count integer,
  skipped_count integer,
  errors jsonb
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  due_lottery public.lotteries%rowtype;
  entry_ids uuid[];
  winning_entry public.lottery_entries%rowtype;
  selected_index integer;
  total_count integer;
  started_at timestamp with time zone;
  completed_at timestamp with time zone;
  audit_payload jsonb;
  v_processed integer := 0;
  v_completed integer := 0;
  v_skipped integer := 0;
  v_errors jsonb := '[]'::jsonb;
begin
  -- TODO: Prefer invoking this from a scheduled Supabase Edge Function or cron job.
  -- This RPC is safe as an MVP frontend fallback because it only processes due
  -- rows, takes row locks, and never accepts winner input from the caller.
  for due_lottery in
    select *
    from public.lotteries
    where status in ('active', 'approved')
      and coalesce(draw_status, 'not_started') = 'not_started'
      and draw_date <= now()
      and deleted_at is null
    order by draw_date asc, created_at asc
    for update skip locked
  loop
    v_processed := v_processed + 1;

    begin
      if exists (
        select 1
        from public.lottery_draw_results
        where lottery_draw_results.lottery_id = due_lottery.id
      ) then
        v_skipped := v_skipped + 1;
        continue;
      end if;

      select array_agg(id order by created_at asc, id asc), count(*)::integer
      into entry_ids, total_count
      from public.lottery_entries
      where lottery_entries.lottery_id = due_lottery.id
        and lottery_entries.status = 'active';

      started_at := now();

      if total_count is null or total_count = 0 then
        audit_payload := jsonb_build_object(
          'reason', 'No entries available',
          'draw_started_at', started_at,
          'draw_completed_at', started_at,
          'automatic', true
        );

        update public.lotteries
        set
          status = 'cancelled',
          draw_status = 'failed',
          draw_started_at = started_at,
          draw_completed_at = started_at,
          draw_audit = audit_payload
        where id = due_lottery.id;

        v_skipped := v_skipped + 1;
        continue;
      end if;

      update public.lotteries
      set
        draw_status = 'running',
        draw_started_at = started_at,
        algorithm_version = 'v1_equal_random'
      where id = due_lottery.id;

      update public.lottery_entries
      set locked_at = started_at
      where lottery_entries.lottery_id = due_lottery.id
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
        'automatic', true,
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
      where lottery_entries.lottery_id = due_lottery.id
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
      where id = due_lottery.id;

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
        due_lottery.id,
        winning_entry.user_id,
        winning_entry.id,
        total_count,
        'v1_equal_random',
        selected_index,
        'pgcrypto_gen_random_bytes_rejection_sampling',
        audit_payload,
        null
      );

      begin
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
          winning_entry.user_id,
          'user',
          'reward_draw_winner',
          'You won a reward draw',
          'Congratulations! Your entry was selected.',
          'lottery',
          due_lottery.id,
          'reward_draw_winner:' || due_lottery.id::text || ':' || winning_entry.user_id::text,
          jsonb_build_object(
            'lottery_id', due_lottery.id,
            'winner_entry_id', winning_entry.id
          )
        )
        on conflict (dedupe_key) do nothing;
      exception when others then
        null;
      end;

      v_completed := v_completed + 1;
    exception when others then
      v_skipped := v_skipped + 1;
      v_errors := v_errors || jsonb_build_array(
        jsonb_build_object(
          'lottery_id', due_lottery.id,
          'message', sqlerrm
        )
      );

      update public.lotteries
      set
        draw_status = 'failed',
        draw_audit = coalesce(draw_audit, '{}'::jsonb) || jsonb_build_object(
          'error', sqlerrm,
          'failed_at', now(),
          'automatic', true
        )
      where id = due_lottery.id
        and draw_status = 'running';
    end;
  end loop;

  return query
  select v_processed, v_completed, v_skipped, v_errors;
end;
$$;

revoke execute on function public.auto_run_due_reward_draws() from public;
grant execute on function public.auto_run_due_reward_draws() to anon, authenticated;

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
  v_lottery_deleted_at timestamp with time zone;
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
    l.entry_cost_points,
    l.deleted_at
  into
    v_lottery_status,
    v_lottery_type,
    v_lottery_entry_cost,
    v_lottery_deleted_at
  from public.lotteries as l
  where l.id = v_lottery_id
  for update;

  if v_lottery_status is null then
    raise exception 'Reward draw not found';
  end if;

  if v_lottery_deleted_at is not null or v_lottery_status = 'cancelled' then
    raise exception 'This reward draw is not active.';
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
