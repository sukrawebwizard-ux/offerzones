create extension if not exists "uuid-ossp";

create table if not exists public.shop_applications (
  id uuid primary key default extensions.uuid_generate_v4(),

  business_name text not null,
  owner_name text not null,
  email text not null,
  phone text,
  vat_number text,
  address text not null,
  business_category text,
  description text,

  status text default 'pending' check (status in ('pending', 'reviewed', 'approved', 'rejected')),

  submitted_by uuid references public.profiles(id) on delete set null,

  admin_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamp,

  created_at timestamp default now(),
  updated_at timestamp default now()
);

create index if not exists shop_applications_status_idx
on public.shop_applications(status);

create index if not exists shop_applications_created_at_idx
on public.shop_applications(created_at desc);

create index if not exists shop_applications_email_idx
on public.shop_applications(email);

create or replace function public.set_shop_applications_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists shop_applications_updated_at on public.shop_applications;
create trigger shop_applications_updated_at
before update on public.shop_applications
for each row execute function public.set_shop_applications_updated_at();

alter table public.shop_applications enable row level security;

drop policy if exists "Anyone can submit shop applications" on public.shop_applications;
create policy "Anyone can submit shop applications"
on public.shop_applications
for insert
with check (true);

drop policy if exists "Admins can manage shop applications" on public.shop_applications;
create policy "Admins can manage shop applications"
on public.shop_applications
for all
to authenticated
using (
  exists (
    select 1 from public.profiles
    where profiles.id = auth.uid()
    and profiles.role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.profiles
    where profiles.id = auth.uid()
    and profiles.role = 'admin'
  )
);

drop policy if exists "Submitters can view own shop applications" on public.shop_applications;
create policy "Submitters can view own shop applications"
on public.shop_applications
for select
to authenticated
using (submitted_by = auth.uid());

create or replace function public.notify_admins_for_shop_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_profile record;
begin
  for admin_profile in
    select id from public.profiles where role = 'admin'
  loop
    perform public.insert_notification(
      admin_profile.id,
      'admin',
      'shop_application_submitted',
      'New shop application',
      new.business_name || ' submitted a shop application.',
      'shop_application',
      new.id,
      'shop_application_submitted:' || admin_profile.id || ':' || new.id,
      jsonb_build_object(
        'business_name', new.business_name,
        'owner_name', new.owner_name,
        'route', '/admin/shop-applications'
      )
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists shop_application_admin_notification on public.shop_applications;
create trigger shop_application_admin_notification
after insert on public.shop_applications
for each row execute function public.notify_admins_for_shop_application();
