create unique index if not exists points_history_unique_earned_source_idx
on public.points_history (user_id, source_type, source_id)
where transaction_type = 'earn'
  and source_id is not null;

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
  current_points public.user_points%rowtype;
  next_balance integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if target_user_id is null then
    target_user_id := auth.uid();
  end if;

  if target_user_id <> auth.uid() and not public.is_admin() then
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

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (target_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;

  select *
  into current_points
  from public.user_points up
  where up.user_id = target_user_id
  for update;

  if exists (
    select 1
    from public.points_history ph
    where ph.user_id = target_user_id
      and ph.source_type = award_source_type
      and ph.source_id = award_source_id
      and ph.transaction_type = 'earn'
  ) then
    return query
    select
      false,
      current_points.user_id,
      current_points.balance,
      current_points.lifetime_earned,
      current_points.lifetime_spent;
    return;
  end if;

  next_balance := current_points.balance + award_points;

  update public.user_points up
  set
    balance = next_balance,
    lifetime_earned = up.lifetime_earned + award_points
  where up.user_id = target_user_id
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
    target_user_id,
    award_points,
    'earn',
    award_source_type,
    award_source_id,
    award_title,
    award_description,
    next_balance,
    coalesce(award_metadata, '{}'::jsonb)
  );

  return query
  select
    true,
    current_points.user_id,
    current_points.balance,
    current_points.lifetime_earned,
    current_points.lifetime_spent;
end;
$$;

revoke execute on function public.award_user_points(uuid, integer, text, uuid, text, text, jsonb) from public;
grant execute on function public.award_user_points(uuid, integer, text, uuid, text, text, jsonb) to authenticated;
