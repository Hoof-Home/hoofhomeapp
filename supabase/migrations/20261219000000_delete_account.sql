-- Deleting your own account, from your profile in the app.
--
-- At every yard you belong to, it does what leaving does: your horses, their visits, your requests (except ones
-- already invoiced), your messages and notifications go, your future lesson bookings are cancelled, and the yard
-- owner is told. Invoices and payments stay with the yard, which must keep them for its accounts; your name is kept
-- on them. Then your login is deleted, so you can't sign in again.
--
-- Someone who runs a yard must remove the yard first (Yard settings › Your data), so a yard is never left with no
-- owner. Returns null when it's done, or a sentence saying why it can't be.

create or replace function public.delete_my_account()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my text := auth.uid()::text;
  v_running text;
  m record;
  u record;
  v_name text;
  v_horses text[];
begin
  if me is null then
    return 'Log in first.';
  end if;

  select string_agg(coalesce(y.settings ->> 'name', 'your yard'), ' and ') into v_running
    from public.memberships ms join public.yards y on y.id = ms.yard_id
    where ms.user_id = me and ms.role = 'yard' and y.settings -> 'closing' ->> 'deleteOn' is null;
  if v_running is not null then
    return 'You run ' || v_running || '. Remove the yard first, in Yard settings under Your data, then delete your account.';
  end if;

  perform set_config('hh.trusted', 'on', true);

  for m in select yard_id from public.memberships where user_id = me and role <> 'yard' loop
    select data ->> 'name' into v_name from public.records where yard_id = m.yard_id and kind = 'users' and id = my;
    select coalesce(array_agg(id), '{}') into v_horses
      from public.records where yard_id = m.yard_id and kind = 'horses' and owner_id = my;

    delete from public.records where yard_id = m.yard_id and (
      (kind in ('horses', 'threads', 'notifications', 'visits') and owner_id = my)
      or (kind = 'visits' and data ->> 'horseId' = any (v_horses))
      or (kind = 'careRequests' and (owner_id = my or data ->> 'horseId' = any (v_horses)))
      or (kind = 'serviceRequests' and owner_id = my and not coalesce((data ->> 'invoiced')::boolean, false))
    );

    update public.records set data = data - 'booking'
      where yard_id = m.yard_id and kind = 'lessons'
        and data -> 'booking' ->> 'ownerId' = my
        and data ->> 'date' >= to_char(current_date, 'YYYY-MM-DD')
        and not coalesce((data -> 'booking' ->> 'invoiced')::boolean, false);

    for u in select user_id from public.memberships where yard_id = m.yard_id and role = 'yard' loop
      perform public.hh_notify(m.yard_id, u.user_id::text, 'left', 'left:' || my || ':' || extract(epoch from now())::bigint,
        coalesce(v_name, 'Someone') || ' deleted their account',
        case when cardinality(v_horses) > 0
          then 'They have left the yard and their horses have been taken off the yard list. Their invoices stay in Billing.'
          else 'They have left the yard. Their invoices stay in Billing.' end,
        '/yard/billing');
    end loop;

    -- Taking their record away also ends their membership and keeps their name for old invoices.
    delete from public.records where yard_id = m.yard_id and kind = 'users' and id = my;
  end loop;

  -- Yards they ran that are already being removed: those go for good on their delete date as planned.
  delete from public.memberships where user_id = me;
  delete from auth.users where id = me;

  perform set_config('hh.trusted', '', true);
  return null;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
