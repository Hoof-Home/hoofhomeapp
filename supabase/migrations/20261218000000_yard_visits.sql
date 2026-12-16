-- Visits the yard owner puts in the diary for the whole yard (the farrier coming on Tuesday). Everyone in the yard
-- sees them; only the yard team changes them. Horse owners add their own horses, each as an ordinary visit.

alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check check (kind in (
    'users', 'horses', 'stables', 'paddocks', 'visits', 'bookings', 'lessons', 'notifications', 'careRequests',
    'events', 'updates', 'threads', 'barnGroups', 'services', 'serviceRequests', 'invoices', 'payments', 'yardVisits',
    'private_users', 'private_careRequests', 'private_serviceRequests'
  ));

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
