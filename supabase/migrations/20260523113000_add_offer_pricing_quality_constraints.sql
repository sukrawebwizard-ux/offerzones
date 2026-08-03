-- Offer quality guardrails for premium marketplace standards.
-- This migration enforces pricing rules for new and updated offers.
--
-- If historical rows violate the rules, constraints are added as NOT VALID
-- (so existing invalid rows are left untouched) but still enforce all future writes.
--
-- Diagnostic query for invalid rows:
-- select id, title, old_price, new_price
-- from public.offers
-- where old_price is null
--    or new_price is null
--    or old_price < 15
--    or new_price >= old_price
--    or (((old_price - new_price) / old_price) * 100) < 10
--    or (((old_price - new_price) / old_price) * 100) > 90;

do $$
declare
  invalid_offers bigint;
begin
  select count(*) into invalid_offers
  from public.offers
  where old_price is null
     or new_price is null
     or old_price < 15
     or new_price >= old_price
     or (
       old_price is not null
       and old_price > 0
       and new_price is not null
       and (
         (((old_price - new_price) / old_price) * 100) < 10
         or (((old_price - new_price) / old_price) * 100) > 90
       )
     );

  if invalid_offers > 0 then
    raise notice
      'Found % existing offers outside pricing rules. Constraints will be NOT VALID (future writes are still enforced). Run the diagnostic query in this migration to clean historical rows, then VALIDATE constraints.',
      invalid_offers;
  end if;
end $$;

alter table public.offers
drop constraint if exists offers_prices_required_check;

alter table public.offers
drop constraint if exists offers_min_original_price_check;

alter table public.offers
drop constraint if exists offers_new_price_lower_check;

alter table public.offers
drop constraint if exists offers_discount_range_check;

alter table public.offers
add constraint offers_prices_required_check
check (
  old_price is not null
  and new_price is not null
) not valid;

alter table public.offers
add constraint offers_min_original_price_check
check (old_price >= 15) not valid;

alter table public.offers
add constraint offers_new_price_lower_check
check (new_price < old_price) not valid;

alter table public.offers
add constraint offers_discount_range_check
check (
  old_price > 0
  and (((old_price - new_price) / old_price) * 100) >= 10
  and (((old_price - new_price) / old_price) * 100) <= 90
) not valid;

do $$
declare
  invalid_offers bigint;
begin
  select count(*) into invalid_offers
  from public.offers
  where old_price is null
     or new_price is null
     or old_price < 15
     or new_price >= old_price
     or (
       old_price is not null
       and old_price > 0
       and new_price is not null
       and (
         (((old_price - new_price) / old_price) * 100) < 10
         or (((old_price - new_price) / old_price) * 100) > 90
       )
     );

  if invalid_offers = 0 then
    alter table public.offers validate constraint offers_prices_required_check;
    alter table public.offers validate constraint offers_min_original_price_check;
    alter table public.offers validate constraint offers_new_price_lower_check;
    alter table public.offers validate constraint offers_discount_range_check;
  else
    raise notice
      'Skipped VALIDATE because % historical offers still violate pricing quality checks.',
      invalid_offers;
  end if;
end $$;
