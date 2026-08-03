alter table public.profiles
add column if not exists member_id text;

alter table public.profiles
add column if not exists membership_tier text default 'Explorer';

alter table public.profiles
alter column membership_tier set default 'Explorer';

create or replace function public.generate_member_id()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  candidate text;
  attempts integer := 0;
begin
  loop
    candidate := 'OZ-' || lpad(floor(random() * 1000000)::integer::text, 6, '0');

    if not exists (
      select 1
      from public.profiles
      where member_id = candidate
    ) then
      return candidate;
    end if;

    attempts := attempts + 1;
    if attempts >= 100 then
      raise exception 'Unable to generate a unique OfferZone member ID';
    end if;
  end loop;
end;
$$;

revoke execute on function public.generate_member_id() from public;

create or replace function public.ensure_profile_membership_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.member_id is null or btrim(new.member_id) = '' then
    new.member_id := public.generate_member_id();
  end if;

  if new.membership_tier is null or btrim(new.membership_tier) = '' then
    new.membership_tier := 'Explorer';
  end if;

  return new;
end;
$$;

revoke execute on function public.ensure_profile_membership_identity() from public;

drop trigger if exists profiles_membership_identity_before_insert on public.profiles;
create trigger profiles_membership_identity_before_insert
before insert on public.profiles
for each row execute function public.ensure_profile_membership_identity();

do $$
declare
  profile_record record;
  next_member_id text;
begin
  for profile_record in
    select id
    from public.profiles
    where member_id is null or btrim(member_id) = ''
  loop
    loop
      next_member_id := public.generate_member_id();

      begin
        update public.profiles
        set member_id = next_member_id
        where id = profile_record.id;

        exit;
      exception when unique_violation then
        null;
      end;
    end loop;
  end loop;
end;
$$;

update public.profiles
set membership_tier = 'Explorer'
where membership_tier is null or btrim(membership_tier) = '';

create unique index if not exists profiles_member_id_unique_idx
on public.profiles (member_id)
where member_id is not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    full_name,
    email,
    date_of_birth,
    member_id,
    membership_tier
  )
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.email,
    case
      when coalesce(new.raw_user_meta_data->>'date_of_birth', '') ~ '^\d{4}-\d{2}-\d{2}$'
      then (new.raw_user_meta_data->>'date_of_birth')::date
      else null
    end,
    public.generate_member_id(),
    'Explorer'
  );

  return new;
end;
$$;
