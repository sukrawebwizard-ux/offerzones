create or replace function public.normalize_shop_application_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin(auth.uid()) then
    new.status = 'pending';
    new.submitted_by = auth.uid();
    new.admin_note = null;
    new.reviewed_by = null;
    new.reviewed_at = null;
  end if;

  return new;
end;
$$;

drop trigger if exists shop_applications_normalize_insert on public.shop_applications;
create trigger shop_applications_normalize_insert
before insert on public.shop_applications
for each row execute function public.normalize_shop_application_insert();
