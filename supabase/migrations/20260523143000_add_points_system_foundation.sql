create extension if not exists "uuid-ossp";

create table if not exists public.user_points (
  id uuid primary key default extensions.uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade unique,
  balance integer default 0 not null check (balance >= 0),
  lifetime_earned integer default 0 not null check (lifetime_earned >= 0),
  lifetime_spent integer default 0 not null check (lifetime_spent >= 0),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.points_history (
  id uuid primary key default extensions.uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade,
  points integer not null,
  transaction_type text not null check (transaction_type in ('earn', 'spend', 'adjustment')),
  source_type text check (
    source_type is null
    or source_type in (
      'offer_claim',
      'review',
      'follow_shop',
      'profile_completion',
      'lottery_entry',
      'admin_adjustment'
    )
  ),
  source_id uuid,
  title text not null,
  description text,
  balance_after integer,
  metadata jsonb,
  created_at timestamp with time zone default now()
);

create index if not exists user_points_user_id_idx
on public.user_points(user_id);

create index if not exists points_history_user_id_idx
on public.points_history(user_id);

create index if not exists points_history_created_at_idx
on public.points_history(created_at desc);

alter table public.user_points enable row level security;
alter table public.points_history enable row level security;

drop policy if exists "Users can view own points" on public.user_points;
create policy "Users can view own points"
on public.user_points
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can view own points history" on public.points_history;
create policy "Users can view own points history"
on public.points_history
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Admins can view all user points" on public.user_points;
create policy "Admins can view all user points"
on public.user_points
for select
to authenticated
using (public.is_admin());

drop policy if exists "Admins can view all points history" on public.points_history;
create policy "Admins can view all points history"
on public.points_history
for select
to authenticated
using (public.is_admin());

grant select on public.user_points to authenticated;
grant select on public.points_history to authenticated;

create or replace function public.touch_user_points_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_points_touch_updated_at on public.user_points;
create trigger user_points_touch_updated_at
before update on public.user_points
for each row execute function public.touch_user_points_updated_at();

create or replace function public.ensure_user_points(target_user_id uuid default auth.uid())
returns table (
  user_id uuid,
  balance integer,
  lifetime_earned integer,
  lifetime_spent integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if target_user_id is null then
    target_user_id := auth.uid();
  end if;

  if target_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to ensure points for another user';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (target_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;

  return query
  select
    up.user_id,
    up.balance,
    up.lifetime_earned,
    up.lifetime_spent
  from public.user_points up
  where up.user_id = target_user_id;
end;
$$;

revoke execute on function public.ensure_user_points(uuid) from public;
grant execute on function public.ensure_user_points(uuid) to authenticated;

create or replace function public.create_user_points_for_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (new.id, 0, 0, 0)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists profiles_create_user_points_after_insert on public.profiles;
create trigger profiles_create_user_points_after_insert
after insert on public.profiles
for each row execute function public.create_user_points_for_profile();

insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
select profiles.id, 0, 0, 0
from public.profiles
on conflict (user_id) do nothing;
