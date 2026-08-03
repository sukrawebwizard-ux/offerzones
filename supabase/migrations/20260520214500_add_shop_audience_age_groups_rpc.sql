create or replace function public.get_shop_audience_age_groups(target_shop_id uuid)
returns table (
  age_group text,
  audience_count integer
)
language sql
security definer
set search_path = public
as $$
  with authorized_shop as (
    select id
    from public.shops
    where id = target_shop_id
      and owner_id = auth.uid()
  ),
  audience_users as (
    select distinct ue.user_id
    from public.user_events ue
    where ue.user_id is not null
      and (
        exists (
          select 1
          from authorized_shop s
          where ue.entity_type = 'shop'
            and ue.entity_id = s.id
            and ue.event_type in ('shop_view', 'shop_follow')
        )
        or exists (
          select 1
          from public.offers o
          join authorized_shop s on s.id = o.shop_id
          where ue.entity_type = 'offer'
            and ue.entity_id = o.id
            and ue.event_type in ('offer_view', 'offer_click', 'offer_save')
        )
      )
  ),
  audience_ages as (
    select
      case
        when date_part('year', age(current_date, p.date_of_birth)) between 18 and 24 then '18-24'
        when date_part('year', age(current_date, p.date_of_birth)) between 25 and 34 then '25-34'
        when date_part('year', age(current_date, p.date_of_birth)) between 35 and 44 then '35-44'
        when date_part('year', age(current_date, p.date_of_birth)) between 45 and 54 then '45-54'
        when date_part('year', age(current_date, p.date_of_birth)) >= 55 then '55+'
        else null
      end as age_group
    from audience_users au
    join public.profiles p on p.id = au.user_id
    where p.date_of_birth is not null
  ),
  buckets(age_group, sort_order) as (
    values
      ('18-24', 1),
      ('25-34', 2),
      ('35-44', 3),
      ('45-54', 4),
      ('55+', 5)
  )
  select
    b.age_group,
    coalesce(count(a.age_group), 0)::integer as audience_count
  from buckets b
  left join audience_ages a on a.age_group = b.age_group
  group by b.age_group, b.sort_order
  order by b.sort_order;
$$;

revoke all on function public.get_shop_audience_age_groups(uuid) from public;
grant execute on function public.get_shop_audience_age_groups(uuid) to authenticated;
