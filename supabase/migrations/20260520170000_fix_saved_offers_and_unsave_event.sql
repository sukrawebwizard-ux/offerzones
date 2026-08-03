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
    'profile_update'
  )
);

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'user_events_entity_type_check'
      and conrelid = 'public.user_events'::regclass
  ) then
    alter table public.user_events drop constraint user_events_entity_type_check;
  end if;
end;
$$;

alter table public.user_events
add constraint user_events_entity_type_check
check (
  entity_type in ('offer', 'shop', 'search', 'profile')
);

alter table public.saved_offers enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'saved_offers_user_offer_unique'
      and conrelid = 'public.saved_offers'::regclass
  ) then
    alter table public.saved_offers
      add constraint saved_offers_user_offer_unique unique (user_id, offer_id);
  end if;
end;
$$;

drop policy if exists "Users can view own saved offers" on public.saved_offers;
create policy "Users can view own saved offers"
on public.saved_offers
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can save offers" on public.saved_offers;
create policy "Users can save offers"
on public.saved_offers
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can unsave own offers" on public.saved_offers;
drop policy if exists "Users can remove own saved offers" on public.saved_offers;
create policy "Users can unsave own offers"
on public.saved_offers
for delete
to authenticated
using (auth.uid() = user_id);
