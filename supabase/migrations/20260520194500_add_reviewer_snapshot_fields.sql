alter table public.reviews
add column if not exists reviewer_name text;

alter table public.reviews
add column if not exists reviewer_email text;

update public.reviews r
set
  reviewer_name = coalesce(
    nullif(btrim(p.full_name), ''),
    nullif(split_part(coalesce(p.email, ''), '@', 1), ''),
    p.email,
    'User'
  ),
  reviewer_email = coalesce(r.reviewer_email, p.email)
from public.profiles p
where p.id = r.user_id
  and (
    r.reviewer_name is null
    or btrim(r.reviewer_name) = ''
    or r.reviewer_email is null
    or btrim(r.reviewer_email) = ''
  );

create or replace function public.populate_review_reviewer_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_name text;
  profile_email text;
begin
  if new.user_id is null then
    if new.reviewer_name is null or btrim(new.reviewer_name) = '' then
      new.reviewer_name := 'User';
    end if;
    return new;
  end if;

  select full_name, email
  into profile_name, profile_email
  from public.profiles
  where id = new.user_id;

  if new.reviewer_email is null or btrim(new.reviewer_email) = '' then
    new.reviewer_email := profile_email;
  end if;

  if new.reviewer_name is null or btrim(new.reviewer_name) = '' then
    new.reviewer_name := coalesce(
      nullif(btrim(profile_name), ''),
      nullif(split_part(coalesce(profile_email, ''), '@', 1), ''),
      profile_email,
      'User'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists reviews_reviewer_snapshot_trigger on public.reviews;
create trigger reviews_reviewer_snapshot_trigger
before insert on public.reviews
for each row execute function public.populate_review_reviewer_snapshot();
