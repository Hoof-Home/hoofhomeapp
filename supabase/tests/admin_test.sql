-- Checks the admin page's functions (20261220000000_admin.sql): only people listed in app_admins see anything.
-- Run it like permissions_test.sql, against a throwaway database with every migration applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/admin_test.sql
-- Everything is rolled back at the end.

begin;

create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;
create function tests.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is distinct from true then
    raise exception 'FAILED: %', what;
  end if;
  raise notice 'ok: %', what;
end;
$$;
-- True if the statement is refused with an error.
create function tests.fails(q text) returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then
  return true;
end;
$$;
grant execute on all functions in schema tests to anon, authenticated;

insert into auth.users (id, email, email_confirmed_at, created_at, last_sign_in_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'boss@example.com', now(), now() - interval '30 days', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'yard@example.com', now(), now() - interval '2 days', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'rider@example.com', null, now(), null);

select tests.login('00000000-0000-0000-0000-0000000000a2');
select public.create_yard('y_admin', '{"name":"Admin Test Yard"}', '{"code":"ADMINYARD"}',
  '[{"kind":"users","id":"00000000-0000-0000-0000-0000000000a2","data":{"name":"Yasmin","role":"yard","phone":"0123"}}]');
select tests.login('00000000-0000-0000-0000-0000000000a3');
select public.join_yard('ADMINYARD', 'Rory', '07700');
select tests.logout();

select set_config('hh.trusted', 'on', true);
insert into public.records (yard_id, kind, id, data) values
  ('y_admin', 'horses', 'h1', '{"name":"Pip","ownerId":"00000000-0000-0000-0000-0000000000a3"}');
select set_config('hh.trusted', '', true);

insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000a1');

-- Not an admin.
select tests.login('00000000-0000-0000-0000-0000000000a2');
select tests.ok(public.am_i_admin() = false, 'a yard owner is not an admin');
select tests.ok(tests.fails('select public.admin_overview()'), 'a yard owner cannot see the overview');
select tests.ok(tests.fails('select * from public.app_admins'), 'the app cannot read the admin list');
select tests.ok(tests.fails($q$insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000a2')$q$),
  'nobody can make themselves an admin');

-- Signed out.
select tests.logout();
set local role anon;
select tests.ok(tests.fails('select public.am_i_admin()'), 'signed-out visitors cannot ask');
select tests.ok(tests.fails('select public.admin_overview()'), 'signed-out visitors cannot see the overview');
reset role;

-- The admin.
select tests.login('00000000-0000-0000-0000-0000000000a1');
select tests.ok(public.am_i_admin(), 'an admin is an admin');
create temp table o as select public.admin_overview() as j;
grant select on o to authenticated;
select tests.ok((select (j -> 'totals' ->> 'people')::int = 3 from o), 'three people');
select tests.ok((select (j -> 'totals' ->> 'newThisWeek')::int = 2 from o), 'two new this week');
select tests.ok((select (j -> 'totals' ->> 'yards')::int = 1 and (j -> 'totals' ->> 'horses')::int = 1 from o), 'one yard, one horse');
select tests.ok((select p ->> 'name' = 'Rory' and p ->> 'phone' = '07700' and p ->> 'confirmed' = 'false'
                   and p -> 'yards' -> 0 ->> 'role' = 'owner' and p -> 'yards' -> 0 ->> 'name' = 'Admin Test Yard'
                 from o, jsonb_array_elements(j -> 'people') p where p ->> 'email' = 'rider@example.com'),
  'a person shows their name, phone, yard and role');
select tests.ok((select y ->> 'owner' = 'Yasmin' and (y ->> 'horseOwners')::int = 1 and (y ->> 'horses')::int = 1
                 from o, jsonb_array_elements(j -> 'yards') y), 'a yard shows its owner and counts');
select tests.ok((select h ->> 'name' = 'Pip' and h ->> 'owner' = 'Rory' and h ->> 'yard' = 'Admin Test Yard'
                 from o, jsonb_array_elements(j -> 'horses') h), 'a horse shows its yard and owner');
select tests.logout();

rollback;
