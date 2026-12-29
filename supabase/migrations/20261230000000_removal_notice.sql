-- Removing a horse owner gives them 7 days' notice, so they can download their data before they lose the yard.
--
-- The notice is kept on the person's record: data -> 'notice' is {from, until, byId, canRequest}. The yard owner gives
-- it, changes it and takes it back (src/data/closing.ts). The server makes sure the horse owner can't change it, refuses
-- extras if the yard has turned those off, and takes them out of the yard when the time is up.
--
-- Run this before the version of the app that gives notice goes live. It changes nobody's data, and running it twice
-- does no harm.

-- The same as in 20261218000000_yard_visits.sql, with the two checks about notices added under "Horse owners".
create or replace function public.records_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rec record;
  r text;
  me text := auth.uid()::text;
  trusted boolean := public.hh_trusted();
  member_role text;
begin
  -- Work out who the record belongs to and whether the whole yard sees it.
  if tg_op <> 'DELETE' then
    new.data := jsonb_set(new.data, '{id}', to_jsonb(new.id));
    new.updated_at := now();
    new.updated_by := auth.uid();
    new.shared := false;
    new.owner_id := null;
    case new.kind
      when 'users' then
        select m.role into member_role from public.memberships m
          where m.yard_id = new.yard_id and m.user_id = public.hh_uuid(new.id);
        new.owner_id := new.id;
      when 'horses', 'careRequests', 'serviceRequests', 'threads', 'invoices', 'payments' then
        new.owner_id := new.data ->> 'ownerId';
      when 'notifications' then
        new.owner_id := new.data ->> 'userId';
      when 'visits' then
        select h.data ->> 'ownerId' into new.owner_id from public.records h
          where h.yard_id = new.yard_id and h.kind = 'horses' and h.id = new.data ->> 'horseId';
      when 'stables', 'paddocks', 'bookings', 'lessons', 'events', 'updates', 'services', 'barnGroups', 'yardVisits' then
        new.shared := true;
      else
        null; -- private_*: the yard team only
    end case;
  end if;

  if tg_op = 'DELETE' then
    rec := old;
  else
    rec := new;
  end if;

  if trusted then
    if tg_op <> 'DELETE' and new.kind = 'users' and member_role is not null then
      new.data := jsonb_set(new.data, '{role}', to_jsonb(member_role));
    end if;
    if tg_op <> 'DELETE' and new.kind = 'users' then
      new.shared := coalesce(new.data ->> 'role', 'owner') <> 'owner';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  r := public.my_role(rec.yard_id);
  if r is null then
    raise exception 'You are not a member of this yard.' using errcode = '42501';
  end if;

  -- A person's role comes from their membership. The yard owner changes it by editing the person's role.
  if tg_op <> 'DELETE' and new.kind = 'users' then
    if r = 'yard' and member_role is not null and new.id <> me then
      if new.data ->> 'role' in ('yard', 'staff', 'owner') and new.data ->> 'role' <> member_role then
        update public.memberships set role = new.data ->> 'role'
          where yard_id = new.yard_id and user_id = public.hh_uuid(new.id);
        member_role := new.data ->> 'role';
      end if;
    end if;
    if member_role is not null then
      new.data := jsonb_set(new.data, '{role}', to_jsonb(member_role));
    elsif r <> 'yard' or new.data ->> 'role' not in ('staff', 'owner') then
      new.data := jsonb_set(new.data, '{role}', to_jsonb('owner'::text));
    end if;
    new.shared := new.data ->> 'role' <> 'owner';
  end if;

  if r = 'yard' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if r = 'staff' then
    if rec.kind in ('invoices', 'payments', 'services')
       or (rec.kind = 'users' and rec.owner_id is distinct from me)
       or (tg_op = 'UPDATE' and old.kind = 'users' and old.owner_id is distinct from me) then
      raise exception 'Only the yard owner can change that.' using errcode = '42501';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- Horse owners.
  case rec.kind
    when 'users', 'horses', 'careRequests', 'serviceRequests', 'threads', 'visits' then
      if (tg_op <> 'INSERT' and old.owner_id is distinct from me)
         or (tg_op <> 'DELETE' and new.owner_id is distinct from me) then
        raise exception 'You can only change your own things.' using errcode = '42501';
      end if;
      -- The set-up fee is the yard's to set and bill.
      if tg_op = 'UPDATE' and new.kind = 'users' then
        new.data := (new.data - 'setupFee')
          || case when old.data ? 'setupFee' then jsonb_build_object('setupFee', old.data -> 'setupFee') else '{}'::jsonb end;
        -- So is their notice: they can't end it, put it off or give themselves one.
        new.data := (new.data - 'notice')
          || case when old.data ? 'notice' then jsonb_build_object('notice', old.data -> 'notice') else '{}'::jsonb end;
      end if;
      -- On notice with extras turned off: they can withdraw what they've asked for, but not ask for more or for something else.
      if tg_op <> 'DELETE' and new.kind = 'serviceRequests'
         and (tg_op = 'INSERT'
              or (old.data -> 'serviceId', old.data -> 'quantity', old.data -> 'date', old.data -> 'horseId')
                 is distinct from (new.data -> 'serviceId', new.data -> 'quantity', new.data -> 'date', new.data -> 'horseId'))
         and exists (select 1 from public.records u
                     where u.yard_id = new.yard_id and u.kind = 'users' and u.id = me
                       and u.data -> 'notice' ->> 'canRequest' = 'false') then
        raise exception 'The yard has turned off extras during your notice period.' using errcode = '42501';
      end if;
      if tg_op = 'INSERT' and new.kind = 'users' then
        raise exception 'Join a yard with its code.' using errcode = '42501';
      end if;
    when 'notifications' then
      -- Anyone in the yard can tell anyone else something; only the person it's for can mark it read or clear it.
      if tg_op <> 'INSERT' and old.owner_id is distinct from me then
        raise exception 'That notification is for someone else.' using errcode = '42501';
      end if;
      if tg_op = 'UPDATE' and new.owner_id is distinct from me then
        raise exception 'That notification is for someone else.' using errcode = '42501';
      end if;
    when 'lessons' then
      -- Owners book and cancel lessons: only the booking changes, and only their own booking.
      if tg_op <> 'UPDATE'
         or (old.data - 'booking') is distinct from (new.data - 'booking')
         or (old.data ? 'booking' and old.data -> 'booking' ->> 'ownerId' is distinct from me)
         or (new.data ? 'booking' and new.data -> 'booking' ->> 'ownerId' is distinct from me)
         or coalesce((old.data -> 'booking' ->> 'invoiced')::boolean, false)
            is distinct from coalesce((new.data -> 'booking' ->> 'invoiced')::boolean, false) then
        raise exception 'You can only book or cancel your own lessons.' using errcode = '42501';
      end if;
    when 'barnGroups' then
      if tg_op = 'DELETE' then
        raise exception 'Only the yard team can remove a group.' using errcode = '42501';
      end if;
    when 'invoices' then
      -- Owners can say they've paid; nothing else on the invoice is theirs to change.
      if tg_op <> 'UPDATE' or old.owner_id is distinct from me
         or (old.data - 'paidClaim') is distinct from (new.data - 'paidClaim') then
        raise exception 'Only the yard can change invoices.' using errcode = '42501';
      end if;
    else
      raise exception 'Only the yard team can change that.' using errcode = '42501';
  end case;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Takes out every horse owner whose notice has run out, in one yard or (with null) in all of them. It does what the
-- yard owner removing someone did before: their horses, visits, requests (except ones already invoiced), messages and
-- notifications go, and their future lessons are freed up. Invoices and payments stay, under their name.
create or replace function public.hh_end_notices(p_yard text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  was text := coalesce(current_setting('hh.trusted', true), '');
  v_today text := to_char(now() at time zone 'Europe/London', 'YYYY-MM-DD');
  p record;
  v_horses text[];
  n integer := 0;
begin
  perform set_config('hh.trusted', 'on', true);
  for p in
    select yard_id, id from public.records
    where kind = 'users' and (p_yard is null or yard_id = p_yard)
      and data ->> 'role' = 'owner'
      and data -> 'notice' ->> 'until' ~ '^\d{4}-\d\d-\d\d$'
      and data -> 'notice' ->> 'until' <= v_today
    for update
  loop
    select coalesce(array_agg(id), '{}') into v_horses
      from public.records where yard_id = p.yard_id and kind = 'horses' and owner_id = p.id;

    delete from public.records where yard_id = p.yard_id and (
      (kind in ('horses', 'threads', 'notifications', 'visits') and owner_id = p.id)
      or (kind = 'visits' and data ->> 'horseId' = any (v_horses))
      or (kind = 'careRequests' and (owner_id = p.id or data ->> 'horseId' = any (v_horses)))
      or (kind = 'serviceRequests' and owner_id = p.id and not coalesce((data ->> 'invoiced')::boolean, false))
    );

    update public.records set data = data - 'booking'
      where yard_id = p.yard_id and kind = 'lessons'
        and data -> 'booking' ->> 'ownerId' = p.id
        and data ->> 'date' >= v_today
        and not coalesce((data -> 'booking' ->> 'invoiced')::boolean, false);

    -- Taking their record away also ends their membership and keeps their name for old invoices.
    delete from public.records where yard_id = p.yard_id and kind = 'users' and id = p.id;
    n := n + 1;
  end loop;
  perform set_config('hh.trusted', was, true);
  return n;
end;
$$;

revoke execute on function public.hh_end_notices(text) from public, anon, authenticated;

-- The app asks this whenever someone opens it, so it doesn't depend on the nightly job: it ends the notices that have
-- run out in the yards the person belongs to. Anyone there may ask, as only ones that have run out are ended.
create or replace function public.end_notices()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  y record;
  n integer := 0;
begin
  for y in select yard_id from public.memberships where user_id = auth.uid() loop
    n := n + public.hh_end_notices(y.yard_id);
  end loop;
  return n;
end;
$$;

revoke execute on function public.end_notices() from public, anon;
grant execute on function public.end_notices() to authenticated;

-- And each night, for yards nobody has opened (needs the pg_cron extension, as the daily clean-up does).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hoofandhome-end-notices', '20 3 * * *', 'select public.hh_end_notices(null)');
  end if;
end;
$$;
