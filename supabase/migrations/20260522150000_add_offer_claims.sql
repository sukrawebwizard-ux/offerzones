create extension if not exists "uuid-ossp";

alter table public.offers
add column if not exists cashier_code text;

alter table public.offers
add column if not exists offer_policies jsonb default '[]'::jsonb;

update public.offers
set offer_policies = '[]'::jsonb
where offer_policies is null;

create unique index if not exists offers_unique_cashier_code_per_shop
on public.offers(shop_id, cashier_code)
where cashier_code is not null and cashier_code <> '';

create table if not exists public.offer_claims (
  id uuid primary key default extensions.uuid_generate_v4(),

  user_id uuid references public.profiles(id) on delete cascade,
  offer_id uuid references public.offers(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete cascade,

  claim_code text unique not null,
  cashier_code text,

  status text default 'claimed',
  -- claimed | redeemed | expired | cancelled

  claimed_at timestamp default now(),
  redeemed_at timestamp,
  expires_at timestamp,

  metadata jsonb,

  created_at timestamp default now()
);

comment on table public.offer_claims is
'Claim validation should later move server-side to prevent client-side policy bypass.';

create index if not exists offer_claims_user_id_idx
on public.offer_claims(user_id);

create index if not exists offer_claims_offer_id_idx
on public.offer_claims(offer_id);

create index if not exists offer_claims_shop_id_idx
on public.offer_claims(shop_id);

create index if not exists offer_claims_claim_code_idx
on public.offer_claims(claim_code);

create unique index if not exists offer_claims_unique_active_user_offer
on public.offer_claims(user_id, offer_id)
where status = 'claimed';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'offer_claims_status_check'
      and conrelid = 'public.offer_claims'::regclass
  ) then
    alter table public.offer_claims drop constraint offer_claims_status_check;
  end if;
end;
$$;

alter table public.offer_claims
add constraint offer_claims_status_check
check (status in ('claimed', 'redeemed', 'expired', 'cancelled'));

alter table public.offer_claims enable row level security;

drop policy if exists "Users can view own claims" on public.offer_claims;
create policy "Users can view own claims"
on public.offer_claims
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can create own claims" on public.offer_claims;
create policy "Users can create own claims"
on public.offer_claims
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Shop owners can view own shop claims" on public.offer_claims;
create policy "Shop owners can view own shop claims"
on public.offer_claims
for select
to authenticated
using (
  exists (
    select 1
    from public.shops
    where shops.id = offer_claims.shop_id
    and shops.owner_id = auth.uid()
  )
);

drop policy if exists "Admins can view all claims" on public.offer_claims;
create policy "Admins can view all claims"
on public.offer_claims
for select
to authenticated
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
    and profiles.role = 'admin'
  )
);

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
