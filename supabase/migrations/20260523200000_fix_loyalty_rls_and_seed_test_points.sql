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
  transaction_type text not null,
  source_type text,
  source_id uuid,
  title text not null,
  description text,
  balance_after integer,
  metadata jsonb,
  created_at timestamp with time zone default now()
);

create table if not exists public.lotteries (
  id uuid primary key default extensions.uuid_generate_v4(),
  title text not null,
  description text,
  prize text,
  entry_cost_points integer default 100,
  draw_date timestamp with time zone,
  status text default 'upcoming',
  winner_user_id uuid references public.profiles(id),
  winner_entry_id uuid,
  draw_started_at timestamp with time zone,
  draw_completed_at timestamp with time zone,
  draw_status text default 'not_started',
  draw_audit jsonb,
  algorithm_version text default 'v1_equal_random',
  created_at timestamp with time zone default now()
);

create table if not exists public.lottery_entries (
  id uuid primary key default extensions.uuid_generate_v4(),
  lottery_id uuid references public.lotteries(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  points_spent integer not null default 100,
  entry_code text unique not null,
  status text default 'active',
  draw_result text default 'pending',
  locked_at timestamp with time zone,
  created_at timestamp with time zone default now()
);

create table if not exists public.lottery_draw_results (
  id uuid primary key default extensions.uuid_generate_v4(),
  lottery_id uuid references public.lotteries(id) on delete cascade,
  winner_user_id uuid references public.profiles(id) on delete set null,
  winner_entry_id uuid references public.lottery_entries(id) on delete set null,
  total_entries integer not null,
  algorithm_version text default 'v1_equal_random',
  random_index integer,
  random_source text,
  draw_audit jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamp with time zone default now()
);

alter table public.lotteries add column if not exists title text;
alter table public.lotteries add column if not exists description text;
alter table public.lotteries add column if not exists prize text;
alter table public.lotteries add column if not exists entry_cost_points integer default 100;
alter table public.lotteries add column if not exists draw_date timestamp with time zone;
alter table public.lotteries add column if not exists status text default 'upcoming';
alter table public.lotteries add column if not exists winner_user_id uuid references public.profiles(id);
alter table public.lotteries add column if not exists winner_entry_id uuid;
alter table public.lotteries add column if not exists draw_started_at timestamp with time zone;
alter table public.lotteries add column if not exists draw_completed_at timestamp with time zone;
alter table public.lotteries add column if not exists draw_status text default 'not_started';
alter table public.lotteries add column if not exists draw_audit jsonb;
alter table public.lotteries add column if not exists algorithm_version text default 'v1_equal_random';
alter table public.lotteries add column if not exists winner_published boolean default true;
alter table public.lotteries add column if not exists created_at timestamp with time zone default now();

alter table public.lottery_entries add column if not exists draw_result text default 'pending';
alter table public.lottery_entries add column if not exists locked_at timestamp with time zone;

create index if not exists user_points_user_id_idx on public.user_points(user_id);
create index if not exists points_history_user_id_idx on public.points_history(user_id);
create index if not exists points_history_created_at_idx on public.points_history(created_at desc);
create index if not exists lottery_entries_lottery_id_idx on public.lottery_entries(lottery_id);
create index if not exists lottery_entries_user_id_idx on public.lottery_entries(user_id);
create index if not exists lottery_entries_created_at_idx on public.lottery_entries(created_at desc);
create index if not exists lottery_draw_results_lottery_id_idx on public.lottery_draw_results(lottery_id);
create unique index if not exists lottery_draw_results_unique_lottery on public.lottery_draw_results(lottery_id);

alter table public.user_points enable row level security;
alter table public.points_history enable row level security;
alter table public.lotteries enable row level security;
alter table public.lottery_entries enable row level security;
alter table public.lottery_draw_results enable row level security;

grant select, insert on public.user_points to authenticated;
grant select on public.points_history to authenticated;
grant select on public.lotteries to anon;
grant all on public.lotteries to authenticated;
grant all on public.lottery_entries to authenticated;
grant select on public.lottery_draw_results to anon;
grant all on public.lottery_draw_results to authenticated;

drop policy if exists "Users can view own points" on public.user_points;
create policy "Users can view own points"
on public.user_points
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can create own points row" on public.user_points;
create policy "Users can create own points row"
on public.user_points
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Admins can view all user points" on public.user_points;
create policy "Admins can view all user points"
on public.user_points
for select
to authenticated
using (public.is_admin());

drop policy if exists "Users can view public lotteries" on public.lotteries;
create policy "Users can view public lotteries"
on public.lotteries
for select
using (status in ('upcoming', 'active', 'completed'));

drop policy if exists "Admins can manage lotteries" on public.lotteries;
create policy "Admins can manage lotteries"
on public.lotteries
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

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
      and coalesce(lotteries.winner_published, true) = true
  )
);

drop policy if exists "Admins can manage draw results" on public.lottery_draw_results;
create policy "Admins can manage draw results"
on public.lottery_draw_results
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());
