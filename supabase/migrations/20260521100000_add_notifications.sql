create extension if not exists "uuid-ossp";

create table if not exists public.notifications (
  id uuid primary key default extensions.uuid_generate_v4(),
  recipient_id uuid references public.profiles(id) on delete cascade,
  recipient_role text not null,
  type text not null,
  title text not null,
  message text,
  entity_type text,
  entity_id uuid,
  is_read boolean default false,
  dedupe_key text unique,
  metadata jsonb,
  created_at timestamp default now()
);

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
create policy "Authenticated users can create notifications"
on public.notifications
for insert
to authenticated
with check (true);

comment on policy "Authenticated users can create notifications" on public.notifications
is 'MVP frontend notification creation for trusted flows. Move important notification fanout, admin alerts, and suspicious activity alerts to Laravel or Supabase Edge Functions with service role before production hardening.';
