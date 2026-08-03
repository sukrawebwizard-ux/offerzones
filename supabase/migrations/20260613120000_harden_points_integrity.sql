alter table public.points_history
drop constraint if exists points_history_transaction_type_check;

alter table public.points_history
add constraint points_history_transaction_type_check
check (transaction_type in ('earn', 'spend', 'adjustment', 'deduct', 'refund'));

alter table public.points_history
drop constraint if exists points_history_source_type_check;

alter table public.points_history
add constraint points_history_source_type_check
check (
  source_type is null
  or source_type in (
    'offer_claim',
    'review',
    'follow_shop',
    'shop_follow',
    'shop_unfollow',
    'profile_completion',
    'lottery_entry',
    'lottery_cancelled_refund',
    'admin_adjustment'
  )
);

create unique index if not exists points_history_unique_spend_source_idx
on public.points_history (user_id, source_type, source_id)
where transaction_type = 'spend'
  and source_id is not null;

create unique index if not exists points_history_unique_deduct_source_idx
on public.points_history (user_id, source_type, source_id)
where transaction_type = 'deduct'
  and source_id is not null;

create unique index if not exists points_history_unique_refund_source_idx
on public.points_history (user_id, source_type, source_id)
where transaction_type = 'refund'
  and source_id is not null;

alter table public.lottery_entries
drop constraint if exists lottery_entries_status_check;

alter table public.lottery_entries
add constraint lottery_entries_status_check
check (status in ('active', 'cancelled', 'winner', 'not_selected', 'refunded'));

alter table public.lottery_entries
drop constraint if exists lottery_entries_draw_result_check;

alter table public.lottery_entries
add constraint lottery_entries_draw_result_check
check (draw_result in ('pending', 'winner', 'not_selected', 'cancelled', 'refunded'));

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

  if award_source_type not in ('offer_claim', 'review', 'follow_shop', 'shop_follow', 'profile_completion') then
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
    select false, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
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
  select true, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
end;
$$;

create or replace function public.deduct_user_points(
  target_user_id uuid,
  deduct_points integer,
  deduct_source_type text,
  deduct_source_id uuid,
  deduct_title text,
  deduct_description text default null,
  deduct_metadata jsonb default '{}'::jsonb
)
returns table (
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
  v_user_id uuid := coalesce(target_user_id, auth.uid());
  v_points public.user_points%rowtype;
  v_requested_points integer := abs(coalesce(deduct_points, 0));
  v_actual_deducted integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to deduct points for another user';
  end if;

  if v_requested_points <= 0 then
    raise exception 'Deduct points must be positive';
  end if;

  if deduct_source_type not in ('shop_unfollow', 'review') then
    raise exception 'Unsupported deduction source type';
  end if;

  if deduct_source_id is null then
    raise exception 'Deduction source ID is required';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (v_user_id, 0, 0, 0)
  on conflict on constraint user_points_user_id_key do nothing;

  select up.*
  into v_points
  from public.user_points up
  where up.user_id = v_user_id
  for update;

  if exists (
    select 1
    from public.points_history ph
    where ph.user_id = v_user_id
      and ph.source_type = deduct_source_type
      and ph.source_id = deduct_source_id
      and ph.transaction_type = 'deduct'
  ) then
    return query
    select false, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
    return;
  end if;

  v_actual_deducted := least(v_points.balance, v_requested_points);

  update public.user_points up
  set balance = greatest(up.balance - v_requested_points, 0)
  where up.user_id = v_user_id
  returning up.*
  into v_points;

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
    -v_requested_points,
    'deduct',
    deduct_source_type,
    deduct_source_id,
    deduct_title,
    deduct_description,
    v_points.balance,
    coalesce(deduct_metadata, '{}'::jsonb)
      || jsonb_build_object(
        'requested_points', v_requested_points,
        'actual_deducted', v_actual_deducted
      )
  );

  return query
  select true, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
end;
$$;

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
    from public.shops s
    where s.id = p_shop_id
      and s.owner_id = v_user_id
  ) then
    raise exception 'Shop owners cannot follow their own shop';
  end if;

  insert into public.followed_shops (user_id, shop_id, notifications_enabled)
  values (v_user_id, p_shop_id, true)
  on conflict (user_id, shop_id) do update
  set notifications_enabled = true;

  v_already_rewarded := exists (
    select 1
    from public.points_history ph
    where ph.user_id = v_user_id
      and ph.source_id = p_shop_id
      and ph.transaction_type = 'earn'
      and ph.source_type in ('shop_follow', 'follow_shop')
  );

  if not v_already_rewarded then
    select *
    into v_award
    from public.award_user_points(
      v_user_id,
      2,
      'shop_follow',
      p_shop_id,
      'Shop followed',
      'You earned 2 points for following a shop.',
      jsonb_build_object('shop_id', p_shop_id)
    );

    return query
    select true, v_award.awarded, v_award.user_id, v_award.balance, v_award.lifetime_earned, v_award.lifetime_spent;
    return;
  end if;

  select up.*
  into v_points
  from public.user_points up
  where up.user_id = v_user_id;

  if v_points.user_id is null then
    perform public.ensure_user_points(v_user_id);

    select up.*
    into v_points
    from public.user_points up
    where up.user_id = v_user_id;
  end if;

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

  delete from public.followed_shops fs
  where fs.user_id = v_user_id
    and fs.shop_id = p_shop_id;

  select ph.id
  into v_follow_reward_id
  from public.points_history ph
  where ph.user_id = v_user_id
    and ph.source_id = p_shop_id
    and ph.transaction_type = 'earn'
    and ph.source_type in ('shop_follow', 'follow_shop')
  order by ph.created_at asc
  limit 1;

  if v_follow_reward_id is not null
    and not exists (
      select 1
      from public.points_history ph
      where ph.user_id = v_user_id
        and ph.source_type = 'shop_unfollow'
        and ph.source_id = p_shop_id
        and ph.transaction_type = 'deduct'
    )
  then
    select *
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
    );

    return query
    select false, v_deduct.deducted, v_deduct.user_id, v_deduct.balance, v_deduct.lifetime_earned, v_deduct.lifetime_spent;
    return;
  end if;

  select up.*
  into v_points
  from public.user_points up
  where up.user_id = v_user_id;

  if v_points.user_id is null then
    perform public.ensure_user_points(v_user_id);

    select up.*
    into v_points
    from public.user_points up
    where up.user_id = v_user_id;
  end if;

  return query
  select false, false, v_points.user_id, v_points.balance, v_points.lifetime_earned, v_points.lifetime_spent;
end;
$$;

create or replace function public.award_review_points(p_review_id uuid)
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
  v_review public.reviews%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select r.*
  into v_review
  from public.reviews r
  where r.id = p_review_id;

  if v_review.id is null then
    raise exception 'Review not found';
  end if;

  if v_review.user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to award points for this review';
  end if;

  if coalesce(v_review.status, 'published') not in ('published', 'pending') then
    raise exception 'Review is not eligible for points';
  end if;

  return query
  select *
  from public.award_user_points(
    v_review.user_id,
    5,
    'review',
    v_review.id,
    'Review submitted',
    'You earned 5 points for sharing your experience.',
    jsonb_build_object(
      'shop_id', v_review.shop_id,
      'offer_id', v_review.offer_id,
      'rating', v_review.rating
    )
  );
end;
$$;

create or replace function public.reverse_review_points(
  p_review_id uuid,
  p_reason text default 'review_removed'
)
returns table (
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
  v_review record;
  v_award public.points_history%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select r.id, r.user_id, r.shop_id, r.offer_id
  into v_review
  from public.reviews r
  where r.id = p_review_id;

  select ph.*
  into v_award
  from public.points_history ph
  where ph.source_type = 'review'
    and ph.source_id = p_review_id
    and ph.transaction_type = 'earn'
  order by ph.created_at asc
  limit 1;

  if v_review.id is null and v_award.id is null then
    return;
  end if;

  if coalesce(v_review.user_id, v_award.user_id) <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to reverse points for this review';
  end if;

  if v_award.id is null then
    return query
    select false, v_review.user_id, up.balance, up.lifetime_earned, up.lifetime_spent
    from public.user_points up
    where up.user_id = v_review.user_id;
    return;
  end if;

  return query
  select *
  from public.deduct_user_points(
    v_award.user_id,
    abs(v_award.points),
    'review',
    p_review_id,
    'Review points reversed',
    'Review points were reversed because the review was removed or hidden.',
    jsonb_build_object(
      'reason', coalesce(nullif(btrim(p_reason), ''), 'review_removed'),
      'original_review_reward_id', v_award.id,
      'shop_id', v_review.shop_id,
      'offer_id', v_review.offer_id
    )
  );
end;
$$;

create or replace function public.award_offer_claim_points(p_claim_id uuid)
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
  v_claim public.offer_claims%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select oc.*
  into v_claim
  from public.offer_claims oc
  where oc.id = p_claim_id;

  if v_claim.id is null then
    raise exception 'Offer claim not found';
  end if;

  if v_claim.user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to award points for this claim';
  end if;

  if coalesce(v_claim.status, '') not in ('claimed', 'redeemed') then
    raise exception 'Offer claim is not eligible for points';
  end if;

  return query
  select *
  from public.award_user_points(
    v_claim.user_id,
    10,
    'offer_claim',
    v_claim.id,
    'Offer claimed',
    'You earned 10 points for claiming an offer.',
    jsonb_build_object(
      'offer_id', v_claim.offer_id,
      'shop_id', v_claim.shop_id,
      'claim_code', v_claim.claim_code
    )
  );
end;
$$;

create or replace function public.award_profile_completion_points(p_user_id uuid default auth.uid())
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
  v_user_id uuid := coalesce(p_user_id, auth.uid());
  v_profile public.profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to award profile points for another user';
  end if;

  select p.*
  into v_profile
  from public.profiles p
  where p.id = v_user_id;

  if v_profile.id is null then
    raise exception 'User profile not found';
  end if;

  if nullif(btrim(coalesce(v_profile.full_name, '')), '') is null
    or v_profile.date_of_birth is null
    or nullif(btrim(coalesce(v_profile.avatar_url, '')), '') is null
  then
    raise exception 'Profile is not complete';
  end if;

  return query
  select *
  from public.award_user_points(
    v_user_id,
    5,
    'profile_completion',
    v_user_id,
    'Profile completed',
    'You earned 5 points for completing your profile.',
    jsonb_build_object('profile_id', v_user_id)
  );
end;
$$;

create or replace function public.reverse_review_points_on_hidden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(old.status, 'published') in ('published', 'pending', 'reported')
    and coalesce(new.status, 'published') = 'hidden'
  then
    perform public.reverse_review_points(new.id, 'review_hidden');
  end if;

  return new;
end;
$$;

drop trigger if exists reviews_reverse_points_after_hidden on public.reviews;
create trigger reviews_reverse_points_after_hidden
after update of status on public.reviews
for each row execute function public.reverse_review_points_on_hidden();

create or replace function public.reverse_review_points_before_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.reverse_review_points(old.id, 'review_deleted');
  return old;
end;
$$;

drop trigger if exists reviews_reverse_points_before_delete on public.reviews;
create trigger reviews_reverse_points_before_delete
before delete on public.reviews
for each row execute function public.reverse_review_points_before_delete();

create or replace function public.refund_cancelled_lottery_entries(p_lottery_id uuid)
returns table (
  refunded_entries integer,
  refunded_points integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lottery public.lotteries%rowtype;
  v_entry record;
  v_refunded_entries integer := 0;
  v_refunded_points integer := 0;
  v_balance_after integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Only admins can refund cancelled reward draws';
  end if;

  select l.*
  into v_lottery
  from public.lotteries l
  where l.id = p_lottery_id
  for update;

  if v_lottery.id is null then
    raise exception 'Reward draw not found';
  end if;

  if v_lottery.status <> 'cancelled' or v_lottery.draw_completed_at is not null or v_lottery.draw_status = 'completed' then
    raise exception 'Only cancelled, incomplete reward draws can be refunded';
  end if;

  for v_entry in
    select le.*
    from public.lottery_entries le
    where le.lottery_id = p_lottery_id
      and coalesce(le.status, 'active') not in ('refunded', 'cancelled')
      and not exists (
        select 1
        from public.points_history ph
        where ph.user_id = le.user_id
          and ph.source_type = 'lottery_cancelled_refund'
          and ph.source_id = le.id
          and ph.transaction_type = 'refund'
      )
    for update
  loop
    insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
    values (v_entry.user_id, 0, 0, 0)
    on conflict on constraint user_points_user_id_key do nothing;

    update public.user_points up
    set balance = up.balance + greatest(coalesce(v_entry.points_spent, 0), 0)
    where up.user_id = v_entry.user_id
    returning up.balance
    into v_balance_after;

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
      v_entry.user_id,
      greatest(coalesce(v_entry.points_spent, 0), 0),
      'refund',
      'lottery_cancelled_refund',
      v_entry.id,
      'Reward draw refund',
      'Entry points were refunded because the reward draw was cancelled.',
      v_balance_after,
      jsonb_build_object(
        'lottery_id', p_lottery_id,
        'entry_code', v_entry.entry_code
      )
    );

    update public.lottery_entries le
    set status = 'refunded',
        draw_result = 'refunded'
    where le.id = v_entry.id;

    v_refunded_entries := v_refunded_entries + 1;
    v_refunded_points := v_refunded_points + greatest(coalesce(v_entry.points_spent, 0), 0);
  end loop;

  return query
  select v_refunded_entries, v_refunded_points;
end;
$$;

revoke execute on function public.award_user_points(uuid, integer, text, uuid, text, text, jsonb) from public;
revoke execute on function public.award_user_points(uuid, integer, text, uuid, text, text, jsonb) from authenticated;
revoke execute on function public.deduct_user_points(uuid, integer, text, uuid, text, text, jsonb) from public;
revoke execute on function public.deduct_user_points(uuid, integer, text, uuid, text, text, jsonb) from authenticated;
revoke execute on function public.award_shop_follow_points(uuid, uuid) from public;
revoke execute on function public.deduct_shop_unfollow_points(uuid, uuid) from public;
revoke execute on function public.award_review_points(uuid) from public;
revoke execute on function public.reverse_review_points(uuid, text) from public;
revoke execute on function public.award_offer_claim_points(uuid) from public;
revoke execute on function public.award_profile_completion_points(uuid) from public;
revoke execute on function public.refund_cancelled_lottery_entries(uuid) from public;
grant execute on function public.award_shop_follow_points(uuid, uuid) to authenticated;
grant execute on function public.deduct_shop_unfollow_points(uuid, uuid) to authenticated;
grant execute on function public.award_review_points(uuid) to authenticated;
grant execute on function public.reverse_review_points(uuid, text) to authenticated;
grant execute on function public.award_offer_claim_points(uuid) to authenticated;
grant execute on function public.award_profile_completion_points(uuid) to authenticated;
grant execute on function public.refund_cancelled_lottery_entries(uuid) to authenticated;
