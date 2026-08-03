-- OfferZone shop-level QR claim flow.
-- One official QR belongs to a shop. Per-offer claim QR links are deprecated.

alter table public.shops
add column if not exists qr_token text unique;

alter table public.shops
add column if not exists qr_generated_at timestamp;

alter table public.shops
add column if not exists qr_generated_by uuid references public.profiles(id);

alter table public.shops
add column if not exists qr_active boolean default false;

create index if not exists shops_qr_token_idx
on public.shops(qr_token)
where qr_token is not null;

-- Admins already have "Admins can manage shops" in earlier migrations.
-- This explicit policy is kept so QR updates remain available if deployments
-- later narrow the broader admin shop management policy.
drop policy if exists "Admins can update shop QR fields" on public.shops;
create policy "Admins can update shop QR fields"
on public.shops
for update
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
    and profiles.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
    and profiles.role = 'admin'
  )
);

create or replace function public.prevent_non_admin_shop_qr_changes()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (
    coalesce(new.qr_token, '') is distinct from coalesce(old.qr_token, '')
    or coalesce(new.qr_active, false) is distinct from coalesce(old.qr_active, false)
    or new.qr_generated_at is distinct from old.qr_generated_at
    or new.qr_generated_by is distinct from old.qr_generated_by
  ) and not exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
    and profiles.role = 'admin'
  ) then
    raise exception 'Only OfferZone admins can update shop QR fields.';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_non_admin_shop_qr_changes on public.shops;
create trigger prevent_non_admin_shop_qr_changes
before update on public.shops
for each row execute function public.prevent_non_admin_shop_qr_changes();

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'user_events_event_type_check'
      and conrelid = 'public.user_events'::regclass
  ) then
    alter table public.user_events drop constraint user_events_event_type_check;
  end if;
end;
$$;

alter table public.user_events
add constraint user_events_event_type_check
check (
  event_type in (
    'search',
    'offer_view',
    'offer_click',
    'shop_view',
    'offer_save',
    'offer_unsave',
    'shop_follow',
    'shop_unfollow',
    'profile_view',
    'profile_update',
    'profile_avatar_update',
    'offer_report',
    'shop_report',
    'review_report',
    'claim_started',
    'shop_qr_scanned',
    'offer_claim',
    'offer_claim_view'
  )
);
