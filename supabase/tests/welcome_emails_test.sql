-- Checks the welcome emails (20261231000000_welcome_emails.sql): that Loops is told once about each person who joins, with the
-- right details, that it's asked to delete them if they go, and that trouble with it never stops anyone joining.
-- Only `npm test -- rules` can run this one, as it has a stand-in for Loops (tests/support/loops.sql).
-- Everything is rolled back at the end.

begin;

do $$
begin
  if to_regnamespace('loops') is null then
    raise exception 'This needs the tests’ stand-in for Loops. Run it with: npm test -- rules';
  end if;
end;
$$;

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
create function tests.fails(q text) returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then
  return true;
end;
$$;
create function tests.key(p text) returns void language sql as $$ select set_config('tests.loops_key', p, true) $$;

-- Somebody signs up, and this is their number.
create function tests.person(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
create function tests.sign_up(n integer, p_email text, p_name text, p_confirmed boolean default true) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
    (tests.person(n), p_email, case when p_confirmed then now() end, jsonb_strip_nulls(jsonb_build_object('name', p_name))) $$;
-- What they do next.
create function tests.set_up(n integer, p_yard text, p_name text) returns void language plpgsql as $$
begin
  perform tests.login(tests.person(n));
  perform public.create_yard(p_yard, jsonb_build_object('name', p_name),
    jsonb_build_object('code', p_yard || 'CODE', 'staffCode', p_yard || 'STAFF'), '[]');
  perform tests.logout();
end;
$$;
create function tests.join(n integer, p_code text) returns void language plpgsql as $$
begin
  perform tests.login(tests.person(n));
  perform public.join_yard(p_code, '', '');
  perform tests.logout();
end;
$$;
create function tests.member(n integer) returns boolean language sql as $$
  select exists (select 1 from public.memberships where user_id = tests.person(n)) $$;

-- What Loops has been told: all of it, or only about one address.
create view tests.said as
  select id, url, headers, convert_from(body, 'UTF8')::jsonb as body from net.http_request_queue order by id;
create function tests.told(p_email text) returns text language sql as $$
  select coalesce(string_agg(body ->> 'eventName', ', ' order by id), '') from tests.said where body ->> 'email' = p_email $$;
create function tests.last() returns tests.said language sql as $$ select * from tests.said order by id desc limit 1 $$;
grant execute on all functions in schema tests to anon, authenticated;

select tests.sign_up(1, 'early@example.com', 'Early Bird');
select tests.sign_up(2, 'yasmin@example.com', 'Yasmin Hall');
select tests.sign_up(3, 'rory@example.com', '  Rory ');
select tests.sign_up(4, 'staff@example.com', null);
select tests.sign_up(5, 'una@example.com', 'Una', false);
select tests.sign_up(6, 'ivy@example.com', 'Ivy Invited');
select tests.sign_up(7, 'late@example.com', 'Late');

-- Before there's a key.
select tests.ok(public.hh_welcome_emails() like 'Nearly there:%', 'with no key, it says to add one');
select tests.set_up(1, 'EARLY', 'Early Yard');
select tests.ok(tests.member(1), 'with no key, setting up a yard works');
select tests.ok(not exists (select 1 from tests.said) and not exists (select 1 from public.welcome_events), 'and Loops is told nothing');

-- The wrong one, another team's, then the right one, copied with a space and a new line.
select tests.key('sk_live_oops');
select tests.ok(public.hh_welcome_emails() like 'Not yet: Loops says that isn’t one of its keys%', 'with the wrong key, it says so');
select tests.key('loops-other');
select tests.ok(public.hh_welcome_emails() like 'Not yet: that key is for the “Trot On” team%', 'with another team’s key, it says whose it is');
select tests.key(E' loops-tests\n');
select tests.ok(public.hh_welcome_emails() like 'Ready:%', 'with the right key, it says it’s ready');
select set_config('tests.loops_down', 'yes', true);
select tests.ok(public.hh_welcome_emails() like 'It should be ready, but%', 'when Loops doesn’t answer, it says that');
select set_config('tests.loops_down', '', true);

-- A yard owner.
select tests.set_up(2, 'HALL', ' Hall "Top" Livery ');
select tests.ok(tests.told('yasmin@example.com') = 'yardOwnerSignedUp', 'Loops is told about somebody setting up a yard');
select tests.ok((select body = jsonb_build_object('eventName', 'yardOwnerSignedUp', 'email', 'yasmin@example.com', 'userId', tests.person(2),
  'firstName', 'Yasmin', 'yardName', 'Hall "Top" Livery', 'userGroup', 'Yard owner') from tests.last()),
  'with their address, first name, yard, which they are and ID, and no more');
select tests.ok((select url = 'https://app.loops.so/api/v1/events/send' and headers ->> 'Authorization' = 'Bearer loops-tests'
  and headers ->> 'Content-Type' = 'application/json' from tests.last()), 'in the right place, with the key');
select tests.ok((select length(headers ->> 'Idempotency-Key') between 1 and 100 from tests.last()), 'and in a way that can’t be sent twice');
select tests.ok((select request_id = (tests.last()).id from public.welcome_events where user_id = tests.person(2)), 'which is kept');
select tests.set_up(2, 'SECOND', 'Second Yard');
select tests.ok(tests.told('yasmin@example.com') = 'yardOwnerSignedUp', 'a second yard isn’t a second welcome');

-- A horse owner, who leaves and comes back.
select tests.join(3, 'HALLCODE');
select tests.ok(tests.told('rory@example.com') = 'horseOwnerSignedUp' and (tests.last()).body @> '{"firstName": "Rory", "userGroup": "Horse owner"}',
  'a horse owner is welcomed');
delete from public.memberships where user_id = tests.person(3);
delete from public.records where kind = 'users' and id = tests.person(3)::text;
select tests.ok(not tests.member(3), 'they leave');
select tests.join(3, 'HALLCODE');
select tests.ok(tests.member(3) and tests.told('rory@example.com') = 'horseOwnerSignedUp', 'and coming back isn’t a second welcome');

-- Staff, who gave no name.
select tests.join(4, 'HALLSTAFF');
select tests.ok(tests.told('staff@example.com') = 'staffJoined' and (tests.last()).body ->> 'userGroup' = 'Staff', 'staff are welcomed');
select tests.ok(not (tests.last()).body ? 'firstName', 'and a name that’s empty is left out');
-- Who also keep a horse, somewhere else.
select tests.join(4, 'SECONDCODE');
select tests.ok(tests.told('staff@example.com') = 'staffJoined, horseOwnerSignedUp', 'somebody who’s both has both');
-- And a yard owner, who does too.
select tests.join(1, 'HALLCODE');
select tests.ok(tests.told('early@example.com') = 'horseOwnerSignedUp' and (tests.last()).body ->> 'userGroup' = 'Yard owner',
  'somebody who runs a yard is still a yard owner when they join another');

-- Somebody the yard owner added by hand, who signs up later.
select set_config('hh.trusted', 'on', true);
insert into public.records (yard_id, kind, id, data) values
  ('HALL', 'users', 'u_ivy', '{"id":"u_ivy","name":"Ivy","role":"owner","email":"ivy@example.com","phone":""}');
select set_config('hh.trusted', '', true);
select tests.login(tests.person(6));
select public.claim_invites();
select tests.logout();
select tests.ok(tests.told('ivy@example.com') = 'horseOwnerSignedUp', 'somebody added by hand is welcomed when they sign up');

-- An address nobody has shown to be theirs.
select tests.join(5, 'HALLCODE');
select tests.ok(tests.member(5) and tests.told('una@example.com') = '', 'an address that isn’t confirmed is never given to Loops');

-- Trouble.
alter function net.http_post(text, jsonb, jsonb, jsonb, integer) rename to broken;
select tests.join(7, 'HALLCODE');
select tests.ok(tests.member(7), 'if it can’t be sent, joining still works');
select tests.ok(not exists (select 1 from public.welcome_events where user_id = tests.person(7)), 'and they don’t count as welcomed');
select tests.login(tests.person(6));
select tests.ok(public.delete_my_account() is null, 'and so does deleting an account');
select tests.logout();
alter function net.broken(text, jsonb, jsonb, jsonb, integer) rename to http_post;

-- Deleting an account: one who had two welcomes, and one who had none.
select tests.login(tests.person(4));
select public.delete_my_account();
select tests.logout();
select tests.ok((select count(*) = 1 and bool_and(body = jsonb_build_object('userId', tests.person(4)) and headers ->> 'Authorization' = 'Bearer loops-tests')
  from tests.said where url = 'https://app.loops.so/api/v1/contacts/delete'), 'Loops is asked, once, to delete somebody who deletes their account');
select tests.login(tests.person(5));
select public.delete_my_account();
select tests.logout();
select tests.ok((select count(*) = 1 from tests.said where url like '%/contacts/delete'), 'but not somebody it never heard of');
delete from public.welcome_events where user_id = tests.person(3);
select tests.ok((select count(*) = 1 from tests.said where url like '%/contacts/delete'), 'nor anyone who still has an account');

-- None of it can be reached from the app.
select tests.login(tests.person(2));
select tests.ok(tests.fails('select * from public.welcome_events'), 'the app can’t see who was welcomed');
select tests.ok(tests.fails('select public.hh_loops_key()'), 'or the key');
select tests.ok(tests.fails($$select public.hh_loops('contacts/delete', '{"email": "rory@example.com"}')$$), 'or tell Loops anything itself');
select tests.ok(tests.fails('select public.hh_welcome_emails()'), 'or ask how things stand');
select tests.logout();

-- Running the file again changes nothing for somebody who joined while there was no key.
create temp table before as select * from public.welcome_events;
\o /dev/null
\ir ../migrations/20261231000000_welcome_emails.sql
\o
select tests.ok(not exists ((table before except table public.welcome_events) union all (table public.welcome_events except table before)),
  'running the file again leaves everyone as they were');
select tests.set_up(1, 'EARLYTOO', 'Early Yard Too');
select tests.ok(tests.told('early@example.com') = 'horseOwnerSignedUp, yardOwnerSignedUp',
  'so somebody who set up a yard while there was no key is welcomed the next time they do');

-- The first time it's run, everyone who's here already counts as welcomed.
drop trigger memberships_send_welcome on public.memberships;
delete from public.welcome_events;
create temp table heard as select count(*) as n from tests.said;
\o /dev/null
\ir ../migrations/20261231000000_welcome_emails.sql
\o
select tests.ok((select count(*) > 0 and count(*) = (select count(distinct (user_id, role)) from public.memberships) and bool_and(request_id is null)
  from public.welcome_events), 'the first time, everyone who’s here already counts as welcomed');
select tests.set_up(2, 'THIRD', 'Third Yard');
select tests.ok((select count(*) = (select n from heard) from tests.said), 'and Loops isn’t told about them');
select tests.login(tests.person(3));
select public.delete_my_account();
select tests.logout();
select tests.ok((select count(*) = (select n from heard) from tests.said), 'even if they delete their account, as it never heard of them');

rollback;
