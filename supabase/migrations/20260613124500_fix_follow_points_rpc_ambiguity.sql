create or replace function public.award_shop_follow_points(
  p_user_id uuid,
  p_shop_id uuid
)
returns table (
  following boolean,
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
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_award record;
  v_points public.user_points%rowtype;
  v_already_rewarded boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to follow for another user';
  end if;

  if p_shop_id is null then
    raise exception 'Shop ID is required';
  end if;

  if exists (
    select 1
    from public.shops as s
    where s.id = p_shop_id
      and s.owner_id = v_user_id
  ) then
    raise exception 'Shop owners cannot follow their own shop';
  end if;

  if not exists (
    select 1
    from public.followed_shops as sf
    where sf.user_id = v_user_id
      and sf.shop_id = p_shop_id
  ) then
    perform public.ensure_user_points(v_user_id);

    select up.*
    into v_points
    from public.user_points as up
    where up.user_id = v_user_id;

    return query
    select false, false, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
    return;
  end if;

  v_already_rewarded := exists (
    select 1
    from public.points_history as ph
    where ph.user_id = v_user_id
      and ph.source_id = p_shop_id
      and ph.transaction_type = 'earn'
      and ph.source_type in ('shop_follow', 'follow_shop')
  );

  if not v_already_rewarded then
    select aw.awarded, aw.user_id, aw.balance, aw.lifetime_earned, aw.lifetime_spent
    into v_award
    from public.award_user_points(
      v_user_id,
      2,
      'shop_follow',
      p_shop_id,
      'Shop followed',
      'You earned 2 points for following a shop.',
      jsonb_build_object('shop_id', p_shop_id)
    ) as aw;

    return query
    select true, v_award.awarded, v_award.user_id, v_award.balance, v_award.lifetime_earned, v_award.lifetime_spent;
    return;
  end if;

  perform public.ensure_user_points(v_user_id);

  select up.*
  into v_points
  from public.user_points as up
  where up.user_id = v_user_id;

  return query
  select true, false, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
end;
$$;

create or replace function public.deduct_shop_unfollow_points(
  p_user_id uuid,
  p_shop_id uuid
)
returns table (
  following boolean,
  deducted boolean,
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
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_deduct record;
  v_points public.user_points%rowtype;
  v_follow_reward_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to unfollow for another user';
  end if;

  if p_shop_id is null then
    raise exception 'Shop ID is required';
  end if;

  select ph.id
  into v_follow_reward_id
  from public.points_history as ph
  where ph.user_id = v_user_id
    and ph.source_id = p_shop_id
    and ph.transaction_type = 'earn'
    and ph.source_type in ('shop_follow', 'follow_shop')
  order by ph.created_at asc
  limit 1;

  if v_follow_reward_id is not null
    and not exists (
      select 1
      from public.points_history as ph
      where ph.user_id = v_user_id
        and ph.source_type = 'shop_unfollow'
        and ph.source_id = p_shop_id
        and ph.transaction_type = 'deduct'
    )
  then
    select de.deducted, de.user_id, de.balance, de.lifetime_earned, de.lifetime_spent
    into v_deduct
    from public.deduct_user_points(
      v_user_id,
      2,
      'shop_unfollow',
      p_shop_id,
      'Shop unfollowed',
      'Follow points were reversed after unfollowing a shop.',
      jsonb_build_object(
        'shop_id', p_shop_id,
        'original_follow_reward_id', v_follow_reward_id
      )
    ) as de;

    return query
    select false, v_deduct.deducted, v_deduct.user_id, v_deduct.balance, v_deduct.lifetime_earned, v_deduct.lifetime_spent;
    return;
  end if;

  perform public.ensure_user_points(v_user_id);

  select up.*
  into v_points
  from public.user_points as up
  where up.user_id = v_user_id;

  return query
  select false, false, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
end;
$$;

revoke execute on function public.award_shop_follow_points(uuid, uuid) from public;
revoke execute on function public.deduct_shop_unfollow_points(uuid, uuid) from public;
grant execute on function public.award_shop_follow_points(uuid, uuid) to authenticated;
grant execute on function public.deduct_shop_unfollow_points(uuid, uuid) to authenticated;
