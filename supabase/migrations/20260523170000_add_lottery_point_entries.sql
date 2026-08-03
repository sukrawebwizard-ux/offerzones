create extension if not exists "uuid-ossp";

create table if not exists public.lotteries (
  id uuid primary key default extensions.uuid_generate_v4(),
  title text,
  description text,
  prize text,
  draw_date timestamp with time zone,
  status text default 'upcoming',
  created_at timestamp with time zone default now()
);

alter table public.lotteries
add column if not exists title text;

alter table public.lotteries
add column if not exists description text;

alter table public.lotteries
add column if not exists prize text;

alter table public.lotteries
add column if not exists draw_date timestamp with time zone;

alter table public.lotteries
add column if not exists status text default 'upcoming';

alter table public.lotteries
add column if not exists created_at timestamp with time zone default now();

alter table public.lotteries
alter column id set default extensions.uuid_generate_v4();

update public.lotteries
set title = 'OfferZone Reward Draw'
where title is null
   or btrim(title) = '';

alter table public.lotteries
alter column title set not null;

alter table public.lotteries
add column if not exists entry_cost_points integer default 100;

alter table public.lotteries
alter column entry_cost_points set default 100;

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
set status = 'upcoming'
where status is null
   or status not in ('upcoming', 'active', 'completed', 'cancelled');

alter table public.lotteries
alter column status set default 'upcoming';

alter table public.lotteries
add constraint lotteries_status_check
check (status in ('upcoming', 'active', 'completed', 'cancelled'));

create table if not exists public.lottery_entries (
  id uuid primary key default extensions.uuid_generate_v4(),
  lottery_id uuid references public.lotteries(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  points_spent integer not null default 100,
  entry_code text unique not null,
  status text default 'active' check (status in ('active', 'cancelled', 'winner', 'not_selected')),
  created_at timestamp with time zone default now()
);

create index if not exists lottery_entries_lottery_id_idx
on public.lottery_entries(lottery_id);

create index if not exists lottery_entries_user_id_idx
on public.lottery_entries(user_id);

create index if not exists lottery_entries_created_at_idx
on public.lottery_entries(created_at desc);

alter table public.lotteries enable row level security;
alter table public.lottery_entries enable row level security;

drop policy if exists "Users can view public lotteries" on public.lotteries;
create policy "Users can view public lotteries"
on public.lotteries
for select
using (status in ('upcoming', 'active', 'completed'));

drop policy if exists "Public can view active lotteries" on public.lotteries;
create policy "Public can view active lotteries"
on public.lotteries
for select
using (status in ('upcoming', 'active', 'completed'));

drop policy if exists "Users can view own lottery entries" on public.lottery_entries;
create policy "Users can view own lottery entries"
on public.lottery_entries
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can create own lottery entries" on public.lottery_entries;
create policy "Users can create own lottery entries"
on public.lottery_entries
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Admins can manage lotteries" on public.lotteries;
create policy "Admins can manage lotteries"
on public.lotteries
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can view all lottery entries" on public.lottery_entries;
create policy "Admins can view all lottery entries"
on public.lottery_entries
for select
to authenticated
using (public.is_admin());

drop policy if exists "Admins can manage lottery entries" on public.lottery_entries;
create policy "Admins can manage lottery entries"
on public.lottery_entries
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

create or replace function public.generate_lottery_entry_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  index_value integer;
begin
  loop
    code := 'OZ-DRAW-';

    for index_value in 1..5 loop
      code := code || substr(alphabet, floor(random() * length(alphabet) + 1)::integer, 1);
    end loop;

    if not exists (
      select 1
      from public.lottery_entries
      where entry_code = code
    ) then
      return code;
    end if;
  end loop;
end;
$$;

create or replace function public.spend_points_for_lottery_entry(
  target_user_id uuid,
  target_lottery_id uuid,
  entry_cost integer default 100,
  requested_entry_code text default null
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
  current_points public.user_points%rowtype;
  target_lottery public.lotteries%rowtype;
  new_entry public.lottery_entries%rowtype;
  final_entry_code text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if target_user_id is null then
    target_user_id := auth.uid();
  end if;

  if target_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Not allowed to enter a reward draw for another user';
  end if;

  select *
  into target_lottery
  from public.lotteries
  where id = target_lottery_id
    and status = 'active';

  if target_lottery.id is null then
    raise exception 'No active reward draw right now.';
  end if;

  entry_cost := coalesce(nullif(entry_cost, 0), coalesce(target_lottery.entry_cost_points, 100), 100);

  if entry_cost <= 0 then
    raise exception 'Entry cost must be positive';
  end if;

  insert into public.user_points (user_id, balance, lifetime_earned, lifetime_spent)
  values (target_user_id, 0, 0, 0)
  on conflict (user_id) do nothing;

  select *
  into current_points
  from public.user_points up
  where up.user_id = target_user_id
  for update;

  if current_points.balance < entry_cost then
    raise exception 'You need % points to enter this reward draw.', entry_cost;
  end if;

  final_entry_code := coalesce(nullif(btrim(requested_entry_code), ''), public.generate_lottery_entry_code());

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
        target_lottery_id,
        target_user_id,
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
    -entry_cost,
    'spend',
    'lottery_entry',
    new_entry.id,
    'Reward draw entry',
    'You used ' || entry_cost::text || ' points to enter a reward draw.',
    current_points.balance,
    jsonb_build_object(
      'lottery_id', target_lottery_id,
      'entry_code', new_entry.entry_code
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

revoke execute on function public.spend_points_for_lottery_entry(uuid, uuid, integer, text) from public;
grant execute on function public.spend_points_for_lottery_entry(uuid, uuid, integer, text) to authenticated;
