create or replace function public.is_admin(user_id uuid default auth.uid())
returns boolean
language sql
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = user_id
      and role = 'admin'
  );
$$;

create or replace function public.is_shop_owner(user_id uuid default auth.uid())
returns boolean
language sql
security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = user_id
      and role = 'shop_owner'
  );
$$;

alter table public.shops enable row level security;
alter table public.shop_invites enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "Admins can manage shops" on public.shops;
create policy "Admins can manage shops"
on public.shops for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can manage shop invites" on public.shop_invites;
create policy "Admins can manage shop invites"
on public.shop_invites for all
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles"
on public.profiles for all
using (public.is_admin())
with check (public.is_admin());

revoke update on public.profiles from authenticated;
grant update (full_name, date_of_birth) on public.profiles to authenticated;
