insert into storage.buckets (id, name, public)
values ('shops', 'shops', true)
on conflict (id) do update
set public = excluded.public;

drop policy if exists "Public can view shop images" on storage.objects;
create policy "Public can view shop images"
on storage.objects for select
using (bucket_id = 'shops');

drop policy if exists "Shop owners upload own shop images" on storage.objects;
create policy "Shop owners upload own shop images"
on storage.objects for insert
with check (
  bucket_id = 'shops'
  and (storage.foldername(name))[1] = 'shops'
  and exists (
    select 1
    from public.shops s
    where s.id::text = (storage.foldername(name))[2]
      and s.owner_id = auth.uid()
  )
  and public.is_shop_owner()
);

drop policy if exists "Shop owners update own shop images" on storage.objects;
create policy "Shop owners update own shop images"
on storage.objects for update
using (
  bucket_id = 'shops'
  and (storage.foldername(name))[1] = 'shops'
  and exists (
    select 1
    from public.shops s
    where s.id::text = (storage.foldername(name))[2]
      and s.owner_id = auth.uid()
  )
  and public.is_shop_owner()
)
with check (
  bucket_id = 'shops'
  and (storage.foldername(name))[1] = 'shops'
  and exists (
    select 1
    from public.shops s
    where s.id::text = (storage.foldername(name))[2]
      and s.owner_id = auth.uid()
  )
  and public.is_shop_owner()
);

drop policy if exists "Shop owners delete own shop images" on storage.objects;
create policy "Shop owners delete own shop images"
on storage.objects for delete
using (
  bucket_id = 'shops'
  and (storage.foldername(name))[1] = 'shops'
  and exists (
    select 1
    from public.shops s
    where s.id::text = (storage.foldername(name))[2]
      and s.owner_id = auth.uid()
  )
  and public.is_shop_owner()
);
