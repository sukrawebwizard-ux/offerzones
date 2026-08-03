create or replace function public.soft_delete_lottery(
  p_lottery_id uuid,
  p_delete_reason text default null
)
returns public.lotteries
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target_lottery public.lotteries%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Only admins can delete reward draws';
  end if;

  select l.*
  into target_lottery
  from public.lotteries as l
  where l.id = p_lottery_id
  for update;

  if target_lottery.id is null then
    raise exception 'Reward draw not found';
  end if;

  update public.lotteries as l
  set
    deleted_at = coalesce(l.deleted_at, now()),
    deleted_by = auth.uid(),
    delete_reason = nullif(btrim(p_delete_reason), ''),
    status = case
      when l.status = 'completed' or l.draw_status = 'completed' then l.status
      else 'cancelled'
    end
  where l.id = p_lottery_id
  returning l.* into target_lottery;

  return target_lottery;
end;
$$;

revoke execute on function public.soft_delete_lottery(uuid, text) from public;
grant execute on function public.soft_delete_lottery(uuid, text) to authenticated;
