drop policy if exists "Shop owners upload own shop images" on storage.objects;
drop policy if exists "Shop owners update own shop images" on storage.objects;
drop policy if exists "Shop owners delete own shop images" on storage.objects;

drop policy if exists "Authenticated users upload shop images" on storage.objects;
create policy "Authenticated users upload shop images"
on storage.objects for insert
with check (
  bucket_id = 'shops'
  and auth.role() = 'authenticated'
);

drop policy if exists "Authenticated users update shop images" on storage.objects;
create policy "Authenticated users update shop images"
on storage.objects for update
using (
  bucket_id = 'shops'
  and auth.role() = 'authenticated'
)
with check (
  bucket_id = 'shops'
  and auth.role() = 'authenticated'
);

drop policy if exists "Authenticated users delete shop images" on storage.objects;
create policy "Authenticated users delete shop images"
on storage.objects for delete
using (
  bucket_id = 'shops'
  and auth.role() = 'authenticated'
);
