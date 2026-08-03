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
