drop policy if exists "Public can view profile basics" on public.profiles;
create policy "Public can view profile basics"
on public.profiles
for select
using (true);
