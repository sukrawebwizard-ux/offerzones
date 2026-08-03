alter table public.reviews
add column if not exists status text not null default 'published';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reviews_status_check'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews
    add constraint reviews_status_check
    check (status in ('published', 'pending', 'hidden', 'reported'));
  end if;
end;
$$;

alter table public.reviews
add column if not exists admin_note text;

alter table public.reviews
add column if not exists moderated_at timestamp with time zone;

alter table public.reviews
add column if not exists moderated_by uuid references public.profiles(id) on delete set null;

create index if not exists reviews_status_idx on public.reviews(status);
create index if not exists reviews_created_at_idx on public.reviews(created_at);
