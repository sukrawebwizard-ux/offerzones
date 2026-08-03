alter table public.offers
add column if not exists policy text;

alter table public.offers
drop constraint if exists offers_policy_length_check;

alter table public.offers
add constraint offers_policy_length_check
check (policy is null or char_length(policy) <= 1000);

insert into storage.buckets (id, name, public)
values ('offers', 'offers', true)
on conflict (id) do update
set public = excluded.public;

drop policy if exists "Public can view offer images" on storage.objects;
create policy "Public can view offer images"
on storage.objects for select
using (bucket_id = 'offers');

drop policy if exists "Shop owners upload own offer images" on storage.objects;
create policy "Shop owners upload own offer images"
on storage.objects for insert
with check (
  bucket_id = 'offers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
);

drop policy if exists "Shop owners update own offer images" on storage.objects;
create policy "Shop owners update own offer images"
on storage.objects for update
using (
  bucket_id = 'offers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
)
with check (
  bucket_id = 'offers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
);

drop policy if exists "Shop owners delete own offer images" on storage.objects;
create policy "Shop owners delete own offer images"
on storage.objects for delete
using (
  bucket_id = 'offers'
  and auth.uid()::text = (storage.foldername(name))[1]
  and public.is_shop_owner()
);
