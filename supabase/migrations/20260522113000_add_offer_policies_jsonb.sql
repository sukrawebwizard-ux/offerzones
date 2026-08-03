-- OfferZone structured policy cards for claim eligibility rules.
-- Required column:
-- alter table offers
-- add column if not exists offer_policies jsonb default '[]'::jsonb;

alter table public.offers
add column if not exists offer_policies jsonb default '[]'::jsonb;

update public.offers
set offer_policies = '[]'::jsonb
where offer_policies is null;

alter table public.offers
alter column offer_policies set default '[]'::jsonb;
