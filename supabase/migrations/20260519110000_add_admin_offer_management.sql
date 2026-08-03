create extension if not exists pg_trgm;

alter table public.offers
add column if not exists hidden boolean not null default false;

alter table public.offers
add column if not exists featured boolean not null default false;

create index if not exists offers_hidden_idx on public.offers(hidden);
create index if not exists offers_expiry_date_idx on public.offers(expiry_date);
create index if not exists offers_title_trgm_idx on public.offers using gin (title gin_trgm_ops);
create index if not exists user_events_offer_engagement_idx
on public.user_events (entity_id, event_type)
where entity_type = 'offer'
  and event_type in ('offer_view', 'offer_click', 'offer_save');

create or replace function public.get_admin_offers(
  search_term text default '',
  filter_status text default 'all',
  page_size integer default 25,
  page_offset integer default 0
)
returns table (
  id uuid,
  shop_id uuid,
  title text,
  image text,
  shop_name text,
  status text,
  expiry_date timestamp with time zone,
  old_price numeric,
  new_price numeric,
  category text,
  offer_type text,
  views bigint,
  clicks bigint,
  saves bigint,
  trend_score bigint,
  hidden boolean,
  featured boolean,
  created_at timestamp with time zone
)
language sql
security definer
set search_path = public
as $$
  with candidate_offers as (
    select
      o.id,
      o.shop_id,
      o.title,
      o.image,
      coalesce(s.name, 'Unknown shop') as shop_name,
      o.status,
      o.expiry_date,
      o.old_price,
      o.new_price,
      o.category,
      o.offer_type,
      coalesce(o.hidden, false) as hidden,
      coalesce(o.featured, false) as featured,
      o.created_at
    from public.offers o
    left join public.shops s on s.id = o.shop_id
    where public.is_admin()
      and coalesce(o.hidden, false) = false
      and (coalesce(search_term, '') = '' or o.title ilike ('%' || search_term || '%'))
      and (
        filter_status = 'all'
        or (filter_status = 'active' and o.expiry_date > now() and o.status = 'active')
        or (filter_status = 'expired' and o.expiry_date < now())
        or filter_status = 'trending'
      )
  ),
  event_counts as (
    select
      ue.entity_id as offer_id,
      count(*) filter (where ue.event_type = 'offer_view') as views,
      count(*) filter (where ue.event_type = 'offer_click') as clicks,
      count(*) filter (where ue.event_type = 'offer_save') as saves
    from public.user_events ue
    join candidate_offers co on co.id = ue.entity_id
    where ue.entity_type = 'offer'
      and ue.event_type in ('offer_view', 'offer_click', 'offer_save')
    group by ue.entity_id
  ),
  rows as (
    select
      co.id,
      co.shop_id,
      co.title,
      co.image,
      co.shop_name,
      co.status,
      co.expiry_date,
      co.old_price,
      co.new_price,
      co.category,
      co.offer_type,
      coalesce(ec.views, 0)::bigint as views,
      coalesce(ec.clicks, 0)::bigint as clicks,
      coalesce(ec.saves, 0)::bigint as saves,
      (
        coalesce(ec.views, 0)
        + (coalesce(ec.clicks, 0) * 2)
        + (coalesce(ec.saves, 0) * 3)
      )::bigint as trend_score,
      co.hidden,
      co.featured,
      co.created_at
    from candidate_offers co
    left join event_counts ec on ec.offer_id = co.id
  )
  select *
  from rows
  order by
    case when filter_status = 'trending' then trend_score end desc nulls last,
    created_at desc
  limit least(greatest(page_size, 1), 100)
  offset greatest(page_offset, 0);
$$;

revoke all on function public.get_admin_offers(text, text, integer, integer) from public;
grant execute on function public.get_admin_offers(text, text, integer, integer) to authenticated;
