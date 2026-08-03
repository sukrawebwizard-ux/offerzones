create or replace function public.get_offer_engagement_counts(offer_ids uuid[])
returns table (
  offer_id uuid,
  views bigint,
  clicks bigint,
  saves bigint
)
language sql
security definer
set search_path = public
as $$
  with ids as (
    select unnest(coalesce(offer_ids, '{}'::uuid[])) as offer_id
  ),
  event_counts as (
    select
      ue.entity_id as offer_id,
      count(*) filter (where ue.event_type = 'offer_view') as views,
      count(*) filter (where ue.event_type = 'offer_click') as clicks,
      count(*) filter (where ue.event_type = 'offer_save') as event_saves
    from public.user_events ue
    join ids on ids.offer_id = ue.entity_id
    where ue.entity_type = 'offer'
      and ue.event_type in ('offer_view', 'offer_click', 'offer_save')
    group by ue.entity_id
  ),
  saved_counts as (
    select
      so.offer_id,
      count(*) as saved_offers_count
    from public.saved_offers so
    join ids on ids.offer_id = so.offer_id
    group by so.offer_id
  )
  select
    ids.offer_id,
    coalesce(ec.views, 0)::bigint as views,
    coalesce(ec.clicks, 0)::bigint as clicks,
    case
      when coalesce(sc.saved_offers_count, 0) > 0 then sc.saved_offers_count
      else coalesce(ec.event_saves, 0)
    end::bigint as saves
  from ids
  left join event_counts ec on ec.offer_id = ids.offer_id
  left join saved_counts sc on sc.offer_id = ids.offer_id;
$$;

revoke all on function public.get_offer_engagement_counts(uuid[]) from public;
grant execute on function public.get_offer_engagement_counts(uuid[]) to anon, authenticated;
