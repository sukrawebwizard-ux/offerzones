alter table public.profiles
add column if not exists privacy_policy_accepted_at timestamp with time zone;

alter table public.profiles
add column if not exists privacy_policy_version text;

grant update (privacy_policy_accepted_at, privacy_policy_version) on public.profiles to authenticated;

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
    privacy_policy_accepted_at,
    privacy_policy_version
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
    case
      when coalesce(new.raw_user_meta_data->>'privacy_policy_accepted_at', '') <> ''
      then (new.raw_user_meta_data->>'privacy_policy_accepted_at')::timestamp with time zone
      else null
    end,
    nullif(new.raw_user_meta_data->>'privacy_policy_version', '')
  );

  return new;
end;
$$;
