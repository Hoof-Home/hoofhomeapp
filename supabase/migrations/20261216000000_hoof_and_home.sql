-- Hoof & Home: the shared backend.
--
-- The app keeps each yard as one object in memory (see src/data/types.ts, `DB`). On the server each yard is split
-- into rows, so the database itself decides who may see and change what:
--
--   yards        one row per yard: its settings (the `Yard` object, minus its codes) and the names of people who left
--   yard_codes   the yard code, staff invite code and referral code. Only the yard owner can read them.
--   memberships  who belongs to which yard, and their role there: 'yard' (yard owner), 'staff' or 'owner' (horse owner)
--   records      every item in the yard (a horse, an invoice, a lesson…), one row each, keyed by kind and id
--
-- Who can see a record:
--   yard owner   everything in their yard
--   staff        everything except invoices and payments, and only their own notifications
--   horse owner  their own things (their horses, requests, invoices, messages…) and the yard's shared lists
--                (stables, fields, lessons, events, the noticeboard, the price list) and the yard team's names
-- Private yard notes (yardNote on requests, a person's checklist and notes) are kept in separate 'private_*' records
-- that only the yard team can read.
--
-- Run this once in the Supabase SQL editor (or with `supabase db push`). It is safe to read top to bottom.

-- ---------------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------------

create table if not exists public.yards (
  id text primary key,
  settings jsonb not null default '{}'::jsonb,
  former jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.yard_codes (
  yard_id text primary key references public.yards (id) on delete cascade,
  code text not null unique,
  staff_code text not null unique,
  referral_code text not null unique
);

create table if not exists public.memberships (
  yard_id text not null references public.yards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('yard', 'staff', 'owner')),
  created_at timestamptz not null default now(),
  primary key (yard_id, user_id)
);
create index if not exists memberships_user_idx on public.memberships (user_id);

create table if not exists public.records (
  yard_id text not null references public.yards (id) on delete cascade,
  kind text not null check (kind in (
    'users', 'horses', 'stables', 'paddocks', 'visits', 'bookings', 'lessons', 'notifications', 'careRequests',
    'events', 'updates', 'threads', 'barnGroups', 'services', 'serviceRequests', 'invoices', 'payments', 'yardVisits',
    'private_users', 'private_careRequests', 'private_serviceRequests'
  )),
  id text not null,
  -- The person this record privately belongs to (worked out by the server from the data, never trusted from the app).
  owner_id text,
  -- Every member of the yard can read it.
  shared boolean not null default false,
  data jsonb not null,
  -- Where it comes in its list (the app keeps lists in order). Only changes when an item is moved or inserted.
  pos double precision,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (yard_id, kind, id)
);
create index if not exists records_owner_idx on public.records (yard_id, owner_id);

-- ---------------------------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------------------------

-- The signed-in person's role in a yard, or null if they're not in it.
create or replace function public.my_role(p_yard text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.memberships where yard_id = p_yard and user_id = auth.uid();
$$;

-- Trusted server functions below switch this on while they work, so the per-record checks step aside.
create or replace function public.hh_trusted()
returns boolean
language sql
stable
as $$
  -- Requests through the Supabase API always carry a role (anon, authenticated or service_role). A direct database
  -- connection (the SQL editor, a migration) carries none, and is trusted like the service role.
  select coalesce(current_setting('hh.trusted', true), '') = 'on'
      or coalesce(auth.role(), 'none') in ('service_role', 'none', '');
$$;

create or replace function public.hh_uuid(p text)
returns uuid
language plpgsql
immutable
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- How codes are written: capitals, digits and hyphens (matches normalizeCode in src/data/yards.ts).
create or replace function public.hh_normalize_code(p text)
returns text
language sql
immutable
as $$
  select regexp_replace(regexp_replace(upper(trim(coalesce(p, ''))), '\s+', '-', 'g'), '[^A-Z0-9-]', '', 'g');
$$;

create or replace function public.hh_code_taken(p_code text, p_yard text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.yard_codes
    where yard_id is distinct from p_yard
      and (code = p_code or staff_code = p_code or referral_code = p_code)
  );
$$;

create or replace function public.hh_notify(p_yard text, p_user text, p_kind text, p_key text, p_title text, p_body text, p_href text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := 'n_' || replace(gen_random_uuid()::text, '-', '');
  was text := coalesce(current_setting('hh.trusted', true), '');
begin
  perform set_config('hh.trusted', 'on', true);
  insert into public.records (yard_id, kind, id, data)
  values (p_yard, 'notifications', v_id, jsonb_build_object(
    'id', v_id, 'userId', p_user, 'kind', p_kind, 'key', p_key, 'title', p_title, 'body', p_body,
    'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'href', p_href,
    'read', false, 'delivered', false
  ));
  perform set_config('hh.trusted', was, true);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Records: who it belongs to, and who may write it
-- ---------------------------------------------------------------------------------------------------------------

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

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
  before insert or update or delete on public.records
  for each row execute function public.records_before_write();

-- When a person's record goes (they left, or the yard owner removed them), so does their membership, and their name
-- is kept so old invoices still say who they were for.
create or replace function public.records_after_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  was text := coalesce(current_setting('hh.trusted', true), '');
begin
  perform set_config('hh.trusted', 'on', true);
  if old.kind = 'users' then
    delete from public.memberships where yard_id = old.yard_id and user_id = public.hh_uuid(old.id) and role <> 'yard';
    update public.yards set former = former || jsonb_build_object(old.id, old.data ->> 'name') where id = old.yard_id;
    delete from public.records where yard_id = old.yard_id and kind = 'private_users' and id = old.id;
  elsif old.kind in ('careRequests', 'serviceRequests') then
    delete from public.records where yard_id = old.yard_id and kind = 'private_' || old.kind and id = old.id;
  end if;
  perform set_config('hh.trusted', was, true);
  return old;
end;
$$;

drop trigger if exists records_after_delete on public.records;
create trigger records_after_delete
  after delete on public.records
  for each row execute function public.records_after_delete();

-- ---------------------------------------------------------------------------------------------------------------
-- Yards: settings belong to the yard owner; codes and referral rewards are kept by the server
-- ---------------------------------------------------------------------------------------------------------------

create or replace function public.yards_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_sub jsonb := coalesce(old.settings -> 'subscription', '{}'::jsonb);
  new_sub jsonb;
begin
  new.updated_at := now();
  new.settings := new.settings - 'id' - 'code' - 'staffCode' - 'referralCode';
  if public.hh_trusted() then
    return new;
  end if;
  if public.my_role(old.id) is distinct from 'yard' then
    raise exception 'Only the yard owner can change the yard''s settings.' using errcode = '42501';
  end if;
  new.former := old.former;
  -- Referral rewards are given by the server, never set by the app.
  new_sub := coalesce(new.settings -> 'subscription', '{}'::jsonb) - 'referredBy' - 'referredByName' - 'referrals' - 'freeUntil';
  new_sub := new_sub || jsonb_strip_nulls(jsonb_build_object(
    'referredBy', old_sub -> 'referredBy', 'referredByName', old_sub -> 'referredByName',
    'referrals', old_sub -> 'referrals', 'freeUntil', old_sub -> 'freeUntil'));
  if new_sub = '{}'::jsonb then
    new.settings := new.settings - 'subscription';
  else
    new.settings := jsonb_set(new.settings, '{subscription}', new_sub);
  end if;
  return new;
end;
$$;

drop trigger if exists yards_before_update on public.yards;
create trigger yards_before_update
  before update on public.yards
  for each row execute function public.yards_before_update();

-- ---------------------------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------------------------

alter table public.yards enable row level security;
alter table public.yard_codes enable row level security;
alter table public.memberships enable row level security;
alter table public.records enable row level security;

drop policy if exists "Members read their yard" on public.yards;
create policy "Members read their yard" on public.yards
  for select to authenticated using (public.my_role(id) is not null);
drop policy if exists "The yard owner changes settings" on public.yards;
create policy "The yard owner changes settings" on public.yards
  for update to authenticated using (public.my_role(id) = 'yard') with check (public.my_role(id) = 'yard');

drop policy if exists "The yard owner reads the codes" on public.yard_codes;
create policy "The yard owner reads the codes" on public.yard_codes
  for select to authenticated using (public.my_role(yard_id) = 'yard');

drop policy if exists "People read their memberships" on public.memberships;
create policy "People read their memberships" on public.memberships
  for select to authenticated using (user_id = auth.uid() or public.my_role(yard_id) = 'yard');

create or replace function public.can_read_record(p_yard text, p_kind text, p_owner text, p_shared boolean)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case public.my_role(p_yard)
    when 'yard' then true
    when 'staff' then p_kind not in ('invoices', 'payments')
      and (p_kind <> 'notifications' or p_owner = auth.uid()::text)
    when 'owner' then p_shared or p_owner = auth.uid()::text
    else false
  end;
$$;

drop policy if exists "Read what you may see" on public.records;
create policy "Read what you may see" on public.records
  for select to authenticated using (public.can_read_record(yard_id, kind, owner_id, shared));
drop policy if exists "Members add records" on public.records;
create policy "Members add records" on public.records
  for insert to authenticated with check (public.my_role(yard_id) is not null);
drop policy if exists "Members change records they can see" on public.records;
create policy "Members change records they can see" on public.records
  for update to authenticated
  using (public.can_read_record(yard_id, kind, owner_id, shared))
  with check (public.my_role(yard_id) is not null);
drop policy if exists "Members remove records they can see" on public.records;
create policy "Members remove records they can see" on public.records
  for delete to authenticated using (public.can_read_record(yard_id, kind, owner_id, shared));

grant select, update on public.yards to authenticated;
grant select on public.yard_codes to authenticated;
grant select on public.memberships to authenticated;
grant select, insert, update, delete on public.records to authenticated;
revoke all on public.yards, public.yard_codes, public.memberships, public.records from anon;

-- ---------------------------------------------------------------------------------------------------------------
-- Server functions the app calls
-- ---------------------------------------------------------------------------------------------------------------

-- A new yard, set up by the signed-in person, who becomes its yard owner. The app builds the starting yard (one
-- barn of ten stables, the usual price list) and sends it here. Codes that are taken are replaced with free ones.
create or replace function public.create_yard(p_id text, p_settings jsonb, p_codes jsonb, p_records jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_code text := public.hh_normalize_code(p_codes ->> 'code');
  v_staff text := public.hh_normalize_code(p_codes ->> 'staffCode');
  v_ref text := public.hh_normalize_code(p_codes ->> 'referralCode');
  item jsonb;
begin
  if me is null then
    raise exception 'Log in first.' using errcode = '42501';
  end if;
  if exists (select 1 from public.yards where id = p_id) then
    raise exception 'That yard already exists.';
  end if;
  if length(v_code) < 4 or public.hh_code_taken(v_code, null) then
    v_code := left(coalesce(nullif(split_part(v_code, '-', 1), ''), 'YARD'), 8) || '-' || (1000 + floor(random() * 9000))::int;
    while public.hh_code_taken(v_code, null) loop
      v_code := split_part(v_code, '-', 1) || '-' || (1000 + floor(random() * 9000))::int;
    end loop;
  end if;
  while v_staff = '' or v_staff = v_code or public.hh_code_taken(v_staff, null) loop
    v_staff := 'STAFF-' || (100000 + floor(random() * 900000))::int;
  end loop;
  while v_ref = '' or v_ref in (v_code, v_staff) or public.hh_code_taken(v_ref, null) loop
    v_ref := 'HH-' || (100000 + floor(random() * 900000))::int;
  end loop;

  perform set_config('hh.trusted', 'on', true);
  insert into public.yards (id, settings) values (p_id, coalesce(p_settings, '{}'::jsonb) - 'id' - 'code' - 'staffCode' - 'referralCode' - 'subscription');
  insert into public.yard_codes (yard_id, code, staff_code, referral_code) values (p_id, v_code, v_staff, v_ref);
  insert into public.memberships (yard_id, user_id, role) values (p_id, me, 'yard');
  for item in select * from jsonb_array_elements(coalesce(p_records, '[]'::jsonb)) loop
    if item ->> 'kind' = 'users' and item ->> 'id' <> me::text then
      continue; -- only the yard owner's own record comes with a new yard
    end if;
    insert into public.records (yard_id, kind, id, data, pos)
      values (p_id, item ->> 'kind', item ->> 'id', item -> 'data', (item ->> 'pos')::double precision);
  end loop;
  perform set_config('hh.trusted', '', true);
  return jsonb_build_object('code', v_code, 'staffCode', v_staff, 'referralCode', v_ref);
end;
$$;

-- Joins the yard whose code this is: the yard code as a horse owner, the staff invite code as staff.
create or replace function public.join_yard(p_code text, p_name text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_email text;
  c text := public.hh_normalize_code(p_code);
  v_yard text;
  v_role text;
  v_name text;
  v_yard_name text;
  u record;
begin
  if me is null then
    raise exception 'Log in first.' using errcode = '42501';
  end if;
  select email into v_email from auth.users where id = me;
  select yard_id, case when code = c then 'owner' else 'staff' end into v_yard, v_role
    from public.yard_codes where c <> '' and (code = c or staff_code = c);
  if v_yard is null then
    return jsonb_build_object('problem', 'No yard has that code. Check it with your yard owner; it''s not case sensitive.');
  end if;
  select settings ->> 'name' into v_yard_name from public.yards where id = v_yard;
  if exists (select 1 from public.memberships where yard_id = v_yard and user_id = me) then
    return jsonb_build_object('problem', 'You''re already part of ' || v_yard_name || '.');
  end if;
  v_name := coalesce(nullif(trim(p_name), ''), split_part(v_email, '@', 1));

  perform set_config('hh.trusted', 'on', true);
  insert into public.memberships (yard_id, user_id, role) values (v_yard, me, v_role);
  insert into public.records (yard_id, kind, id, data) values (v_yard, 'users', me::text, jsonb_strip_nulls(jsonb_build_object(
    'id', me::text, 'role', v_role, 'name', v_name, 'email', v_email, 'phone', coalesce(p_phone, ''),
    'setupDue', case when v_role = 'owner' then true end,
    'tips', jsonb_build_object('on', true, 'seen', '[]'::jsonb)
  )))
  on conflict (yard_id, kind, id) do nothing;

  for u in select m.user_id from public.memberships m where m.yard_id = v_yard and m.role = 'yard' loop
    perform public.hh_notify(v_yard, u.user_id::text, 'join', 'join:' || me::text,
      v_name || ' joined ' || v_yard_name || case when v_role = 'staff' then ' as staff' else '' end,
      case when v_role = 'staff'
        then 'They joined with your staff invite. They see horse care and requests, but not passports, vaccinations or billing.'
        else 'They signed up with your yard code. They can add their horses now; you set the livery, stable and field.' end,
      '/yard-settings?tab=Users');
  end loop;
  perform set_config('hh.trusted', '', true);
  return jsonb_build_object('yardId', v_yard, 'role', v_role);
end;
$$;

-- People the yard owner added by hand (before they had an account) are linked to the account that signs up with the
-- same, confirmed, email address: their horses, invoices and messages come with them.
create or replace function public.claim_invites()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  r record;
  n integer := 0;
begin
  if me is null then
    return 0;
  end if;
  select email, email_confirmed_at into v_email, v_confirmed from auth.users where id = me;
  if v_email is null or v_confirmed is null then
    return 0;
  end if;
  perform set_config('hh.trusted', 'on', true);
  for r in
    select rec.yard_id, rec.id as old_id, rec.data ->> 'role' as role
    from public.records rec
    where rec.kind = 'users'
      and lower(trim(rec.data ->> 'email')) = lower(v_email)
      and public.hh_uuid(rec.id) is null
      and not exists (select 1 from public.memberships m where m.yard_id = rec.yard_id and m.user_id = me)
  loop
    insert into public.memberships (yard_id, user_id, role)
      values (r.yard_id, me, case when r.role = 'staff' then 'staff' else 'owner' end);
    -- Ids are unique random tokens, so swapping the quoted id everywhere in the yard's records is safe.
    delete from public.records where yard_id = r.yard_id and kind in ('users', 'private_users') and id = me::text;
    update public.records
      set data = replace(data::text, '"' || r.old_id || '"', '"' || me::text || '"')::jsonb,
          id = case when id = r.old_id then me::text else id end
      where yard_id = r.yard_id and (data::text like '%"' || r.old_id || '"%' or id = r.old_id);
    -- Visits belong to the horse's owner: work them out again now the horses have moved over.
    update public.records set data = data where yard_id = r.yard_id and kind = 'visits';
    update public.yards set former = former - r.old_id where id = r.yard_id;
    n := n + 1;
  end loop;
  perform set_config('hh.trusted', '', true);
  return n;
end;
$$;

-- The signed-in person's name, email and mobile follow them to every yard they're in.
create or replace function public.sync_profile(p_name text, p_email text, p_phone text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  perform set_config('hh.trusted', 'on', true);
  update public.records
    set data = data || jsonb_build_object('name', p_name, 'email', p_email, 'phone', p_phone)
    where kind = 'users' and id = auth.uid()::text
      and yard_id in (select yard_id from public.memberships where user_id = auth.uid());
  perform set_config('hh.trusted', '', true);
end;
$$;

-- The yard owner changes the yard code or the staff invite code. Returns a problem, or null when it's done.
create or replace function public.set_yard_code(p_yard text, p_code text, p_which text default 'code')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c text := public.hh_normalize_code(p_code);
begin
  if public.my_role(p_yard) is distinct from 'yard' then
    return 'Only the yard owner can change the code.';
  end if;
  if length(c) < 4 then
    return 'Use at least 4 letters or numbers.';
  end if;
  if length(c) > 16 then
    return 'Keep it to 16 characters or fewer.';
  end if;
  if public.hh_code_taken(c, p_yard)
     or exists (select 1 from public.yard_codes where yard_id = p_yard
                and ((p_which = 'code' and c in (staff_code, referral_code))
                  or (p_which = 'staff' and c in (code, referral_code)))) then
    return 'Another yard already uses that code. Try another.';
  end if;
  if p_which = 'staff' then
    update public.yard_codes set staff_code = c where yard_id = p_yard;
  else
    update public.yard_codes set code = c where yard_id = p_yard;
  end if;
  return null;
end;
$$;

-- Another yard's referral code, typed into this yard's promo code box: that yard earns free months.
create or replace function public.apply_referral(p_yard text, p_code text, p_months integer default 3)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c text := public.hh_normalize_code(p_code);
  v_ref text;
  v_ref_name text;
  v_here_name text;
  v_sub jsonb;
  v_from date;
  v_until date;
  u record;
begin
  if public.my_role(p_yard) is distinct from 'yard' then
    return jsonb_build_object('problem', 'Only the yard owner can do that.');
  end if;
  select yard_id into v_ref from public.yard_codes where referral_code = c;
  if v_ref is null then
    return jsonb_build_object('problem', 'That code isn''t recognised. Check it and try again.');
  end if;
  if v_ref = p_yard then
    return jsonb_build_object('problem', 'That''s your own referral code. Share it with another yard.');
  end if;
  select settings ->> 'name', settings -> 'subscription' into v_here_name, v_sub from public.yards where id = p_yard;
  if v_sub ? 'referredBy' then
    return jsonb_build_object('problem', 'You''ve already used a referral code.');
  end if;
  select settings ->> 'name' into v_ref_name from public.yards where id = v_ref;

  perform set_config('hh.trusted', 'on', true);
  update public.yards
    set settings = jsonb_set(settings, '{subscription}',
      coalesce(settings -> 'subscription', '{}'::jsonb) || jsonb_build_object('referredBy', v_ref, 'referredByName', v_ref_name))
    where id = p_yard;

  select greatest(coalesce((settings -> 'subscription' ->> 'freeUntil')::date, current_date), current_date)
    into v_from from public.yards where id = v_ref;
  v_until := (v_from + make_interval(months => p_months))::date;
  update public.yards
    set settings = jsonb_set(settings, '{subscription}',
      coalesce(settings -> 'subscription', '{}'::jsonb)
      || jsonb_build_object(
        'freeUntil', to_char(v_until, 'YYYY-MM-DD'),
        'referrals', coalesce(settings -> 'subscription' -> 'referrals', '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('yardId', p_yard, 'name', v_here_name, 'date', to_char(current_date, 'YYYY-MM-DD')))))
    where id = v_ref;

  for u in select m.user_id from public.memberships m where m.yard_id = v_ref and m.role = 'yard' loop
    perform public.hh_notify(v_ref, u.user_id::text, 'join', 'referral:' || p_yard,
      v_here_name || ' used your referral code',
      'You''ve earned ' || p_months || ' months free, until ' || to_char(v_until, 'YYYY-MM-DD') || '. Thank you for spreading the word!',
      '/yard-settings?tab=Subscription');
  end loop;
  perform set_config('hh.trusted', '', true);
  return jsonb_build_object('done',
    'Thanks! ' || v_ref_name || ' referred you, and they''ve earned ' || p_months || ' months free.', 'name', v_ref_name);
end;
$$;

-- Yards their owner removed from Hoof & Home are deleted for good once their 7 days are up.
create or replace function public.purge_closed_yards()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  perform set_config('hh.trusted', 'on', true);
  delete from public.yards
    where settings -> 'closing' ->> 'deleteOn' is not null
      and (settings -> 'closing' ->> 'deleteOn')::date <= current_date;
  get diagnostics n = row_count;
  perform set_config('hh.trusted', '', true);
  return n;
end;
$$;

revoke execute on function public.purge_closed_yards() from public, anon, authenticated;
revoke execute on function public.hh_notify(text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.create_yard(text, jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.join_yard(text, text, text) from public, anon;
revoke execute on function public.claim_invites() from public, anon;
revoke execute on function public.sync_profile(text, text, text) from public, anon;
revoke execute on function public.set_yard_code(text, text, text) from public, anon;
revoke execute on function public.apply_referral(text, text, integer) from public, anon;
grant execute on function public.create_yard(text, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.join_yard(text, text, text) to authenticated;
grant execute on function public.claim_invites() to authenticated;
grant execute on function public.sync_profile(text, text, text) to authenticated;
grant execute on function public.set_yard_code(text, text, text) to authenticated;
grant execute on function public.apply_referral(text, text, integer) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Photos and documents (passports, vaccination cards, logos, payment screenshots)
-- Kept in a private bucket, one folder per yard; only that yard's members can open them.
-- ---------------------------------------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('yard-files', 'yard-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
      on conflict (id) do nothing;

    drop policy if exists "Yard members read yard files" on storage.objects;
    create policy "Yard members read yard files" on storage.objects for select to authenticated
      using (bucket_id = 'yard-files' and public.my_role((storage.foldername(name))[1]) is not null);
    drop policy if exists "Yard members add yard files" on storage.objects;
    create policy "Yard members add yard files" on storage.objects for insert to authenticated
      with check (bucket_id = 'yard-files' and public.my_role((storage.foldername(name))[1]) is not null);
    drop policy if exists "The yard owner removes yard files" on storage.objects;
    create policy "The yard owner removes yard files" on storage.objects for delete to authenticated
      using (bucket_id = 'yard-files' and public.my_role((storage.foldername(name))[1]) = 'yard');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Live updates: the app listens for changes to its yard and refreshes
-- ---------------------------------------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'records') then
      alter publication supabase_realtime add table public.records;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'yards') then
      alter publication supabase_realtime add table public.yards;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Daily clean-up (needs the pg_cron extension: Database → Extensions → pg_cron in the Supabase dashboard)
-- ---------------------------------------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hoofandhome-purge-closed-yards', '15 3 * * *', 'select public.purge_closed_yards()');
  end if;
end;
$$;
