create extension if not exists "uuid-ossp";
create extension if not exists pgcrypto;

alter table public.lotteries
add column if not exists winner_user_id uuid references public.profiles(id);

alter table public.lotteries
add column if not exists winner_entry_id uuid references public.lottery_entries(id);

alter table public.lotteries
add column if not exists draw_started_at timestamp with time zone;

alter table public.lotteries
add column if not exists draw_completed_at timestamp with time zone;

alter table public.lotteries
add column if not exists draw_status text default 'not_started';

alter table public.lotteries
add column if not exists draw_audit jsonb;

alter table public.lotteries
add column if not exists algorithm_version text default 'v1_equal_random';

update public.lotteries
set draw_status = 'not_started'
where draw_status is null
   or draw_status not in ('not_started', 'running', 'completed', 'failed');

alter table public.lotteries
alter column draw_status set default 'not_started';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'lotteries_draw_status_check'
      and conrelid = 'public.lotteries'::regclass
  ) then
    alter table public.lotteries drop constraint lotteries_draw_status_check;
  end if;
end;
$$;

alter table public.lotteries
add constraint lotteries_draw_status_check
check (draw_status in ('not_started', 'running', 'completed', 'failed'));

alter table public.lottery_entries
add column if not exists locked_at timestamp with time zone;

alter table public.lottery_entries
add column if not exists draw_result text default 'pending';

update public.lottery_entries
set draw_result = case
  when status = 'winner' then 'winner'
  when status = 'not_selected' then 'not_selected'
  else 'pending'
end
where draw_result is null
   or draw_result not in ('pending', 'winner', 'not_selected');

alter table public.lottery_entries
alter column draw_result set default 'pending';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'lottery_entries_draw_result_check'
      and conrelid = 'public.lottery_entries'::regclass
  ) then
    alter table public.lottery_entries drop constraint lottery_entries_draw_result_check;
  end if;
end;
$$;

alter table public.lottery_entries
add constraint lottery_entries_draw_result_check
check (draw_result in ('pending', 'winner', 'not_selected'));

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

create index if not exists lottery_draw_results_lottery_id_idx
on public.lottery_draw_results(lottery_id);

create unique index if not exists lottery_draw_results_unique_lottery
on public.lottery_draw_results(lottery_id);

alter table public.lottery_draw_results enable row level security;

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
  )
);

drop policy if exists "Admins can manage draw results" on public.lottery_draw_results;
create policy "Admins can manage draw results"
on public.lottery_draw_results
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

comment on policy "Admins can manage lotteries" on public.lotteries is
'Admins can update lotteries, including reward draw status and winner fields.';

comment on policy "Admins can manage lottery entries" on public.lottery_entries is
'Admins can update lottery_entries, including locked_at and draw_result.';

create or replace function public.secure_random_int(max_exclusive integer)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  random_bytes bytea;
  random_value bigint;
  max_uint bigint := 4294967296;
  unbiased_limit bigint;
begin
  if max_exclusive is null or max_exclusive <= 0 then
    raise exception 'max_exclusive must be positive';
  end if;

  unbiased_limit := max_uint - (max_uint % max_exclusive);

  loop
    random_bytes := gen_random_bytes(4);
    random_value :=
      (get_byte(random_bytes, 0)::bigint << 24) |
      (get_byte(random_bytes, 1)::bigint << 16) |
      (get_byte(random_bytes, 2)::bigint << 8) |
      get_byte(random_bytes, 3)::bigint;

    if random_value < unbiased_limit then
      return (random_value % max_exclusive)::integer;
    end if;
  end loop;
end;
$$;

create or replace function public.run_reward_draw(
  target_lottery_id uuid,
  admin_user_id uuid default auth.uid()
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
  target_lottery public.lotteries%rowtype;
  entry_ids uuid[];
  winning_entry public.lottery_entries%rowtype;
  selected_index integer;
  total_count integer;
  started_at timestamp with time zone;
  completed_at timestamp with time zone;
  audit_payload jsonb;
begin
  -- TODO: Reward draw execution should run in trusted server-side logic such as Laravel API, Supabase Edge Function, or secure backend job.
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if admin_user_id is null then
    admin_user_id := auth.uid();
  end if;

  if admin_user_id <> auth.uid() then
    raise exception 'Admin user mismatch';
  end if;

  if not public.is_admin() then
    raise exception 'Only admins can run reward draws';
  end if;

  select *
  into target_lottery
  from public.lotteries
  where id = target_lottery_id
  for update;

  if target_lottery.id is null then
    raise exception 'Reward draw not found';
  end if;

  if target_lottery.status <> 'active' then
    raise exception 'Only active reward draws can be run';
  end if;

  if target_lottery.draw_status in ('running', 'completed') then
    raise exception 'This draw has already been completed.';
  end if;

  if exists (
    select 1
    from public.lottery_draw_results
    where lottery_draw_results.lottery_id = target_lottery_id
  ) then
    raise exception 'This draw has already been completed.';
  end if;

  select array_agg(id order by created_at asc, id asc), count(*)::integer
  into entry_ids, total_count
  from public.lottery_entries
  where lottery_entries.lottery_id = target_lottery_id
    and lottery_entries.status = 'active';

  if total_count is null or total_count = 0 then
    raise exception 'No entries available for this draw.';
  end if;

  started_at := now();

  update public.lotteries
  set
    draw_status = 'running',
    draw_started_at = started_at,
    algorithm_version = 'v1_equal_random'
  where id = target_lottery_id;

  update public.lottery_entries
  set locked_at = started_at
  where lottery_entries.lottery_id = target_lottery_id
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
    'admin_user_id', admin_user_id,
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
  where lottery_entries.lottery_id = target_lottery_id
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
  where id = target_lottery_id;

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
    target_lottery_id,
    winning_entry.user_id,
    winning_entry.id,
    total_count,
    'v1_equal_random',
    selected_index,
    'pgcrypto_gen_random_bytes_rejection_sampling',
    audit_payload,
    admin_user_id
  );

  return query
  select
    target_lottery_id,
    winning_entry.user_id,
    winning_entry.id,
    winning_entry.entry_code,
    profiles.full_name,
    profiles.email,
    total_count,
    selected_index,
    completed_at,
    audit_payload
  from public.profiles
  where profiles.id = winning_entry.user_id;
exception
  when others then
    if target_lottery_id is not null then
      update public.lotteries
      set draw_status = 'failed'
      where id = target_lottery_id
        and draw_status = 'running';
    end if;
    raise;
end;
$$;

revoke execute on function public.secure_random_int(integer) from public;
grant execute on function public.secure_random_int(integer) to authenticated;

revoke execute on function public.run_reward_draw(uuid, uuid) from public;
grant execute on function public.run_reward_draw(uuid, uuid) to authenticated;
