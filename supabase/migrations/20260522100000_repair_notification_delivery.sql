create extension if not exists "uuid-ossp";

create table if not exists public.notifications (
  id uuid primary key default extensions.uuid_generate_v4()
);

alter table public.notifications
add column if not exists recipient_id uuid references public.profiles(id) on delete cascade;

alter table public.notifications
add column if not exists recipient_role text;

alter table public.notifications
add column if not exists type text;

alter table public.notifications
add column if not exists title text;

alter table public.notifications
add column if not exists message text;

alter table public.notifications
add column if not exists entity_type text;

alter table public.notifications
add column if not exists entity_id uuid;

alter table public.notifications
add column if not exists is_read boolean default false;

alter table public.notifications
add column if not exists dedupe_key text;

alter table public.notifications
add column if not exists metadata jsonb;

alter table public.notifications
add column if not exists created_at timestamp default now();

alter table public.notifications
alter column recipient_role set not null,
alter column type set not null,
alter column title set not null,
alter column is_read set default false,
alter column created_at set default now();

create unique index if not exists notifications_dedupe_key_unique_idx
on public.notifications(dedupe_key)
where dedupe_key is not null;

create index if not exists notifications_recipient_id_idx
on public.notifications(recipient_id);

create index if not exists notifications_is_read_idx
on public.notifications(is_read);

create index if not exists notifications_created_at_idx
on public.notifications(created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
on public.notifications
for select
to authenticated
using (recipient_id = auth.uid());

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
on public.notifications
for update
to authenticated
using (recipient_id = auth.uid())
with check (recipient_id = auth.uid());

drop policy if exists "Authenticated users can create notifications" on public.notifications;
drop policy if exists "Authenticated users can insert notifications" on public.notifications;
create policy "Authenticated users can insert notifications"
on public.notifications
for insert
to authenticated
with check (true);

comment on policy "Authenticated users can insert notifications" on public.notifications
is 'MVP frontend notification creation for trusted flows. Move notification creation to Laravel or Supabase Edge Functions later using service role.';

create or replace function public.insert_notification(
  p_recipient_id uuid,
  p_recipient_role text,
  p_type text,
  p_title text,
  p_message text default null,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_dedupe_key text default null,
  p_metadata jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_recipient_id is null or p_recipient_role is null or p_type is null or p_title is null then
    return;
  end if;

  if p_dedupe_key is not null and exists (
    select 1 from public.notifications where dedupe_key = p_dedupe_key
  ) then
    return;
  end if;

  insert into public.notifications (
    recipient_id,
    recipient_role,
    type,
    title,
    message,
    entity_type,
    entity_id,
    is_read,
    dedupe_key,
    metadata
  )
  values (
    p_recipient_id,
    p_recipient_role,
    p_type,
    p_title,
    p_message,
    p_entity_type,
    p_entity_id,
    false,
    p_dedupe_key,
    p_metadata
  );
end;
$$;

comment on function public.insert_notification(uuid, text, text, text, text, text, uuid, text, jsonb)
is 'MVP notification insertion helper. Long term, move notification generation to Laravel or Supabase Edge Functions with service role where appropriate.';

create or replace function public.notify_admins_for_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_profile record;
  notification_message text;
begin
  notification_message := case new.target_type
    when 'offer' then 'An offer has been reported and needs moderation.'
    when 'shop' then 'A shop has been reported and needs moderation.'
    when 'review' then 'A review has been reported and needs moderation.'
    else 'A report has been submitted and needs moderation.'
  end;

  for admin_profile in
    select id from public.profiles where role = 'admin'
  loop
    perform public.insert_notification(
      admin_profile.id,
      'admin',
      'new_report_submitted',
      'New report submitted',
      notification_message,
      'report',
      new.id,
      'new_report_submitted:' || admin_profile.id || ':' || new.id,
      jsonb_build_object(
        'report_id', new.id,
        'target_type', new.target_type,
        'target_id', new.target_id,
        'reason', new.reason,
        'reporter_id', new.reporter_id
      )
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists reports_notify_admins_trigger on public.reports;
create trigger reports_notify_admins_trigger
after insert on public.reports
for each row execute function public.notify_admins_for_report();

create or replace function public.notify_followers_for_active_offer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  shop_row record;
  follower_row record;
begin
  if new.status <> 'active' then
    return new;
  end if;

  if tg_op = 'UPDATE' and coalesce(old.status, '') = 'active' then
    return new;
  end if;

  select id, name into shop_row
  from public.shops
  where id = new.shop_id;

  if shop_row.id is null then
    return new;
  end if;

  for follower_row in
    select user_id
    from public.followed_shops
    where shop_id = new.shop_id
      and coalesce(notifications_enabled, true) = true
      and user_id is not null
  loop
    perform public.insert_notification(
      follower_row.user_id,
      'user',
      'new_offer_from_followed_shop',
      'New offer from ' || coalesce(shop_row.name, 'a followed shop'),
      coalesce(new.title, 'A new offer') || ' is now available.',
      'offer',
      new.id,
      'new_offer_from_followed_shop:' || follower_row.user_id || ':' || new.id,
      jsonb_build_object(
        'shop_id', new.shop_id,
        'shop_name', shop_row.name,
        'offer_title', new.title
      )
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists offers_notify_followers_insert_trigger on public.offers;
create trigger offers_notify_followers_insert_trigger
after insert on public.offers
for each row execute function public.notify_followers_for_active_offer();

drop trigger if exists offers_notify_followers_update_trigger on public.offers;
create trigger offers_notify_followers_update_trigger
after update of status on public.offers
for each row execute function public.notify_followers_for_active_offer();

create or replace function public.notify_shop_owner_for_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  shop_row record;
begin
  select id, owner_id, name into shop_row
  from public.shops
  where id = new.shop_id;

  if shop_row.owner_id is null then
    return new;
  end if;

  perform public.insert_notification(
    shop_row.owner_id,
    'shop_owner',
    'new_review_received',
    'New review received',
    'Your shop received a new ' || coalesce(new.rating::text, '') || '-star review.',
    'review',
    new.id,
    'new_review_received:' || shop_row.owner_id || ':' || new.id,
    jsonb_build_object(
      'shop_id', new.shop_id,
      'shop_name', shop_row.name,
      'offer_id', new.offer_id,
      'rating', new.rating
    )
  );

  return new;
end;
$$;

drop trigger if exists reviews_notify_shop_owner_trigger on public.reviews;
create trigger reviews_notify_shop_owner_trigger
after insert on public.reviews
for each row execute function public.notify_shop_owner_for_review();
