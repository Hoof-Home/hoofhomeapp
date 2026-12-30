-- Checks who can see and change what. Run it against a local or throwaway database that has the migration applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/permissions_test.sql
-- Everything happens inside one transaction that is rolled back at the end, so it leaves nothing behind.
-- It stops at the first check that fails and says which.

begin;

create schema tests;
grant usage on schema tests to authenticated;

-- Acts as a signed-in person, as the Supabase API would.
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
-- True if the statement is refused (an error, or it touches no rows).
create function tests.refused(q text) returns boolean language plpgsql as $$
declare
  n integer;
begin
  execute q;
  get diagnostics n = row_count;
  return n = 0;
exception when others then
  return true;
end;
$$;
grant execute on all functions in schema tests to authenticated;

-- The people.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'yard@example.com', now()),   -- yard owner
  ('00000000-0000-0000-0000-00000000000b', 'staff@example.com', now()),  -- staff
  ('00000000-0000-0000-0000-00000000000c', 'one@example.com', now()),    -- horse owner 1
  ('00000000-0000-0000-0000-00000000000d', 'two@example.com', now()),    -- horse owner 2
  ('00000000-0000-0000-0000-00000000000e', 'other@example.com', now()),  -- someone at another yard
  ('00000000-0000-0000-0000-00000000000f', 'hand@example.com', now());   -- added by hand before signing up

-- The yard owner sets up a yard.
select tests.login('00000000-0000-0000-0000-00000000000a');
select public.create_yard('y_test', '{"name":"Test Yard","code":"IGNORED","arenas":["Arena"]}',
  '{"code":"TESTYARD","staffCode":"STAFF-111111","referralCode":"HH-111111"}',
  '[{"kind":"users","id":"00000000-0000-0000-0000-00000000000a","data":{"name":"Yara","role":"yard","email":"yard@example.com"}},
    {"kind":"users","id":"u_sneaky","data":{"name":"Not allowed","role":"yard"}},
    {"kind":"stables","id":"s1","data":{"name":"Box 1","block":"Main Barn"}},
    {"kind":"services","id":"sv1","data":{"name":"Clip","price":40}}]');
select tests.ok((select count(*) from records where kind = 'users') = 1, 'a new yard keeps only its owner''s own record');
select tests.ok((select settings ? 'code' from yards where id = 'y_test') = false, 'codes are not kept in the settings');
select tests.ok((select code from yard_codes where yard_id = 'y_test') = 'TESTYARD', 'the yard owner reads the yard code');

-- People join with the codes.
select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.ok(public.join_yard('testyard', 'Olly', '07700') ->> 'role' = 'owner', 'the yard code joins as a horse owner');
select tests.ok(public.join_yard('TESTYARD', 'Olly', '07700') ? 'problem', 'joining twice is refused');
select tests.ok(public.join_yard('NOPE', 'Olly', '') ? 'problem', 'a wrong code is refused');
select tests.login('00000000-0000-0000-0000-00000000000d');
select public.join_yard('TESTYARD', 'Tess', '');
select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.ok(public.join_yard('staff-111111', 'Sid', '') ->> 'role' = 'staff', 'the staff invite joins as staff');

select tests.login('00000000-0000-0000-0000-00000000000a');
select tests.ok((select count(*) from records where kind = 'notifications') = 3, 'the yard owner is told when each person joins');

-- Horses.
select tests.login('00000000-0000-0000-0000-00000000000c');
insert into records (yard_id, kind, id, data) values ('y_test', 'horses', 'h1', '{"name":"Bramble","ownerId":"00000000-0000-0000-0000-00000000000c"}');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_test', 'horses', 'h2', '{"name":"Not mine","ownerId":"00000000-0000-0000-0000-00000000000d"}')$q$),
  'an owner can''t add a horse for someone else');
select tests.ok((select count(*) from records where kind = 'horses') = 1, 'an owner sees their own horse');
select tests.ok((select count(*) from records where kind = 'stables') = 1, 'an owner sees the stables');
select tests.ok((select count(*) from records where kind = 'users') = 3, 'an owner sees themselves and the yard team, not other owners');
select tests.ok(tests.refused($q$update records set data = data || '{"name":"Box 9"}' where kind = 'stables'$q$), 'an owner can''t change the stables');
select tests.ok((select count(*) from yard_codes) = 0, 'an owner can''t read the yard''s codes');
select tests.ok(tests.refused($q$update yards set settings = settings || '{"name":"Mine now"}'$q$), 'an owner can''t change the yard''s settings');
insert into records (yard_id, kind, id, data) values ('y_test', 'visits', 'v1', '{"horseId":"h1","kind":"Farrier","date":"2030-01-01","done":false}');
select tests.ok((select owner_id from records where kind = 'visits' and id = 'v1') = '00000000-0000-0000-0000-00000000000c', 'a visit belongs to the horse''s owner');
update records set data = data || '{"role":"yard"}' where kind = 'users' and id = '00000000-0000-0000-0000-00000000000c';
select tests.ok((select data ->> 'role' from records where kind = 'users' and id = '00000000-0000-0000-0000-00000000000c') = 'owner', 'an owner can''t make themselves the yard owner');

select tests.login('00000000-0000-0000-0000-00000000000d');
select tests.ok((select count(*) from records where kind in ('horses', 'visits')) = 0, 'another owner doesn''t see that horse or its visits');
select tests.ok(tests.refused($q$delete from records where kind = 'horses'$q$), 'another owner can''t delete it');

select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.ok((select count(*) from records where kind = 'horses') = 1, 'staff see every horse');
update records set data = data || '{"quirks":"Bites"}' where kind = 'horses' and id = 'h1';
select tests.ok((select data ->> 'quirks' from records where id = 'h1') = 'Bites', 'staff can update horse care');

-- Requests and the yard's private notes.
select tests.login('00000000-0000-0000-0000-00000000000c');
insert into records (yard_id, kind, id, data) values ('y_test', 'careRequests', 'cr1', '{"ownerId":"00000000-0000-0000-0000-00000000000c","horseId":"h1","status":"Sent"}');
select tests.login('00000000-0000-0000-0000-00000000000b');
insert into records (yard_id, kind, id, data) values ('y_test', 'private_careRequests', 'cr1', '{"yardNote":"Owner is late paying"}');
select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.ok((select count(*) from records where kind like 'private_%') = 0, 'owners never see the yard''s private notes');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_test', 'private_careRequests', 'cr1', '{}')$q$), 'owners can''t write private notes');
select public.save_records('y_test', '[{"kind":"careRequests","id":"cr1","data":{"ownerId":"00000000-0000-0000-0000-00000000000c","horseId":"h1","status":"Sent","keepIn":true}}]');
select tests.ok((select data ->> 'keepIn' from records where id = 'cr1') = 'true', 'an owner changes their own request');
insert into records (yard_id, kind, id, data) values ('y_test', 'careRequests', 'cr_gone', '{"ownerId":"00000000-0000-0000-0000-00000000000c","horseId":"h1","status":"Sent"}');
select tests.login('00000000-0000-0000-0000-00000000000d');
select tests.ok(tests.refused($q$delete from records where id = 'cr_gone'$q$), 'another owner can''t withdraw it');
select tests.login('00000000-0000-0000-0000-00000000000c');
delete from records where id = 'cr_gone';
select tests.ok((select count(*) from records where id = 'cr_gone') = 0, 'an owner withdraws their own request');

-- Lessons.
select tests.login('00000000-0000-0000-0000-00000000000a');
insert into records (yard_id, kind, id, data) values ('y_test', 'lessons', 'l1', '{"date":"2030-01-01","time":"10:00"}');
select tests.login('00000000-0000-0000-0000-00000000000c');
update records set data = data || '{"booking":{"ownerId":"00000000-0000-0000-0000-00000000000c","bookedAt":"x","invoiced":false}}' where kind = 'lessons' and id = 'l1';
select tests.ok((select data -> 'booking' ->> 'ownerId' from records where id = 'l1') = '00000000-0000-0000-0000-00000000000c', 'an owner books a lesson');
select tests.ok(tests.refused($q$update records set data = data || '{"time":"11:00"}' where kind = 'lessons'$q$), 'an owner can''t move a lesson');
select tests.login('00000000-0000-0000-0000-00000000000d');
select tests.ok(tests.refused($q$update records set data = data - 'booking' where kind = 'lessons'$q$), 'an owner can''t cancel someone else''s lesson');
select tests.login('00000000-0000-0000-0000-00000000000c');
update records set data = data - 'booking' where kind = 'lessons' and id = 'l1';
select tests.ok((select not data ? 'booking' from records where id = 'l1'), 'an owner cancels their own lesson');

-- Invoices and payments.
select tests.login('00000000-0000-0000-0000-00000000000a');
insert into records (yard_id, kind, id, data) values ('y_test', 'invoices', 'i1', '{"ownerId":"00000000-0000-0000-0000-00000000000c","number":"1","lines":[{"qty":1,"unitPrice":400}],"status":"Sent"}');
select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.ok((select count(*) from records where kind in ('invoices', 'payments')) = 0, 'staff don''t see invoices');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_test', 'invoices', 'i2', '{"ownerId":"00000000-0000-0000-0000-00000000000c"}')$q$), 'staff can''t raise invoices');
select tests.login('00000000-0000-0000-0000-00000000000d');
select tests.ok((select count(*) from records where kind = 'invoices') = 0, 'an owner doesn''t see other owners'' invoices');
select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.ok((select count(*) from records where kind = 'invoices') = 1, 'an owner sees their own invoice');
update records set data = data || '{"paidClaim":{"at":"x","method":"Bank transfer"}}' where kind = 'invoices' and id = 'i1';
select tests.ok((select data ? 'paidClaim' from records where id = 'i1'), 'an owner says they''ve paid');
select tests.ok(tests.refused($q$update records set data = data || '{"lines":[]}' where kind = 'invoices'$q$), 'an owner can''t change the invoice itself');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_test', 'payments', 'p1', '{"ownerId":"00000000-0000-0000-0000-00000000000c","amount":400}')$q$), 'an owner can''t record their own payment');

-- Saving the way the app does (save_records): each change is an update if the row is there, an insert if it's new.
select tests.login('00000000-0000-0000-0000-00000000000c');
select public.save_records('y_test', jsonb_build_array(jsonb_build_object('kind', 'users', 'id', '00000000-0000-0000-0000-00000000000c',
  'data', (select data from records where kind = 'users' and id = '00000000-0000-0000-0000-00000000000c') || '{"tips":{"on":true,"seen":["home"]}}')));
select tests.ok((select data -> 'tips' -> 'seen' ->> 0 from records where kind = 'users' and id = '00000000-0000-0000-0000-00000000000c') = 'home',
  'the app saves an owner''s own profile (e.g. a tip closed)');
select public.save_records('y_test', jsonb_build_array(jsonb_build_object('kind', 'lessons', 'id', 'l1', 'pos', 0,
  'data', (select data from records where id = 'l1') || '{"booking":{"ownerId":"00000000-0000-0000-0000-00000000000c","bookedAt":"y","invoiced":false}}')));
select tests.ok((select data ? 'booking' from records where id = 'l1'), 'the app books a lesson for an owner');
select public.save_records('y_test', jsonb_build_array(jsonb_build_object('kind', 'horses', 'id', 'h3', 'pos', 5,
  'data', '{"name":"Pip","ownerId":"00000000-0000-0000-0000-00000000000c"}'::jsonb)));
select tests.ok((select pos from records where id = 'h3') = 5, 'the app adds a new horse, in its place in the list');
select tests.ok(tests.refused($q$select public.save_records('y_test', '[{"kind":"stables","id":"s1","data":{"name":"Mine"}}]')$q$)
  or (select data ->> 'name' from records where kind = 'stables' and id = 's1') = 'Box 1', 'the app can''t change the stables for an owner');
select tests.login('00000000-0000-0000-0000-00000000000d');
select tests.ok(tests.refused($q$select public.save_records('y_test', '[{"kind":"horses","id":"h1","data":{"name":"Taken","ownerId":"00000000-0000-0000-0000-00000000000d"}}]')$q$),
  'the app can''t save over another owner''s horse');
select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.ok((select data ->> 'name' from records where id = 'h1') = 'Bramble', 'and the horse is unchanged');

-- Yard visits: the yard owner books one for everyone; owners add and take off their own horses.
select tests.login('00000000-0000-0000-0000-00000000000a');
select public.save_records('y_test', '[{"kind":"yardVisits","id":"yv1","data":{"kind":"Farrier","date":"2030-02-01","practitioner":"Dan"}}]');
insert into records (yard_id, kind, id, data) values ('y_test', 'horses', 'hy', '{"name":"Yard Cob","ownerId":"00000000-0000-0000-0000-00000000000a"}');
select public.save_records('y_test', '[{"kind":"visits","id":"vy","data":{"horseId":"hy","kind":"Farrier","date":"2030-02-01","done":false,"yardVisitId":"yv1"}}]');
select tests.ok((select count(*) from records where kind = 'visits' and id = 'vy') = 1, 'the yard owner adds their own horse to a yard visit');
select tests.login('00000000-0000-0000-0000-00000000000c');
select tests.ok((select count(*) from records where kind = 'yardVisits') = 1, 'an owner sees the yard visit');
select tests.ok(tests.refused($q$select public.save_records('y_test', '[{"kind":"yardVisits","id":"yv1","data":{"kind":"Vet","date":"2030-02-01"}}]')$q$)
  or (select data ->> 'kind' from records where id = 'yv1') = 'Farrier', 'an owner can''t change the yard visit');
select tests.ok(tests.refused($q$delete from records where kind = 'yardVisits'$q$), 'an owner can''t delete the yard visit');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_test', 'yardVisits', 'yv2', '{"kind":"Vet","date":"2030-03-01"}')$q$),
  'an owner can''t add a yard visit');
select public.save_records('y_test', '[{"kind":"visits","id":"vc","data":{"horseId":"h1","kind":"Farrier","date":"2030-02-01","done":false,"yardVisitId":"yv1"}}]');
select tests.ok((select owner_id from records where id = 'vc') = '00000000-0000-0000-0000-00000000000c', 'an owner adds their horse to the yard visit');
select tests.ok(tests.refused($q$select public.save_records('y_test', '[{"kind":"visits","id":"vx","data":{"horseId":"hy","kind":"Farrier","date":"2030-02-01","done":false,"yardVisitId":"yv1"}}]')$q$),
  'an owner can''t add someone else''s horse');
select tests.ok((select count(*) from records where kind = 'visits' and data ->> 'yardVisitId' = 'yv1') = 1, 'an owner sees only their own horse on it');
select tests.login('00000000-0000-0000-0000-00000000000d');
select tests.ok((select count(*) from records where kind = 'visits' and data ->> 'yardVisitId' = 'yv1') = 0, 'another owner doesn''t see who was added');
select tests.login('00000000-0000-0000-0000-00000000000a');
select tests.ok((select count(*) from records where kind = 'visits' and data ->> 'yardVisitId' = 'yv1') = 2, 'the yard owner sees every horse added');
delete from records where kind = 'visits' and id = 'vc';
select tests.ok((select count(*) from records where kind = 'visits' and id = 'vc') = 0, 'the yard owner can take an owner''s horse off');
select tests.login('00000000-0000-0000-0000-00000000000c');
select public.save_records('y_test', '[{"kind":"visits","id":"vc","data":{"horseId":"h1","kind":"Farrier","date":"2030-02-01","done":false,"yardVisitId":"yv1"}}]');
delete from records where kind = 'visits' and id = 'vc';
select tests.ok((select count(*) from records where kind = 'visits' and id = 'vc') = 0, 'an owner can take their own horse off');

-- Notifications.
insert into records (yard_id, kind, id, data) values ('y_test', 'notifications', 'n_o1', '{"userId":"00000000-0000-0000-0000-00000000000a","title":"Paid","read":false}');
select tests.ok((select count(*) from records where kind = 'notifications' and id = 'n_o1') = 0, 'an owner can tell the yard something, then not read it back');
select tests.login('00000000-0000-0000-0000-00000000000b');
select tests.ok((select count(*) from records where kind = 'notifications') = 0, 'staff only see their own notifications');

-- The yard owner changes someone's access, and the server keeps the referral rewards.
select tests.login('00000000-0000-0000-0000-00000000000a');
update records set data = data || '{"role":"staff"}' where kind = 'users' and id = '00000000-0000-0000-0000-00000000000d';
select tests.ok((select role from memberships where user_id = '00000000-0000-0000-0000-00000000000d') = 'staff', 'the yard owner makes someone staff');
update yards set settings = settings || '{"subscription":{"freeUntil":"2099-01-01"},"name":"Test Yard Ltd"}' where id = 'y_test';
select tests.ok((select settings -> 'subscription' ->> 'freeUntil' is distinct from '2099-01-01' and settings ->> 'name' = 'Test Yard Ltd' from yards where id = 'y_test'),
  'the yard owner renames the yard, but can''t give themselves free months');
select tests.ok(public.set_yard_code('y_test', 'staff-111111') is not null, 'the yard code can''t clash with a staff code');
select tests.ok(public.set_yard_code('y_test', 'new code') is null, 'the yard owner changes the yard code');
select tests.ok((select code from yard_codes) = 'NEW-CODE', 'the new code is written the usual way');

-- Someone at another yard sees nothing here, and can say which yard told them about Hoof & Home (plans_test.sql has more).
select tests.login('00000000-0000-0000-0000-00000000000e');
select tests.ok((select count(*) from records) = 0 and (select count(*) from yards) = 0, 'someone outside the yard sees nothing');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_test', 'horses', 'hx', '{"ownerId":"00000000-0000-0000-0000-00000000000e"}')$q$), 'someone outside the yard can''t add to it');
select public.create_yard('y_other', '{"name":"Other Yard"}', '{"code":"NEW-CODE"}', '[]');
select tests.ok((select code from yard_codes) <> 'NEW-CODE', 'a taken code is replaced with a free one');
select tests.ok(public.apply_referral('y_other', 'hh-111111') ? 'done', 'a referral code is accepted');
select tests.ok(public.apply_referral('y_other', 'hh-111111') ? 'problem', 'a yard can only use one referral code');
select tests.login('00000000-0000-0000-0000-00000000000a');
select tests.ok((select settings -> 'subscription' -> 'referrals' -> 0 ->> 'name' from yards where id = 'y_test') = 'Other Yard', 'the referring yard sees who used its code');

-- Someone the yard owner added by hand signs up and gets their horse and invoice.
insert into records (yard_id, kind, id, data) values
  ('y_test', 'users', 'u_hand1', '{"name":"Hana","role":"owner","email":"Hand@Example.com"}'),
  ('y_test', 'horses', 'h_hand', '{"name":"Pip","ownerId":"u_hand1"}'),
  ('y_test', 'visits', 'v_hand', '{"horseId":"h_hand","kind":"Vet"}'),
  ('y_test', 'invoices', 'i_hand', '{"ownerId":"u_hand1","number":"2"}');
select tests.login('00000000-0000-0000-0000-00000000000f');
select tests.ok(public.claim_invites() = 1, 'signing up with the same email links the person');
select tests.ok((select count(*) from records where kind in ('horses', 'visits', 'invoices')) = 3, 'they see their horse, its visits and their invoice');
select tests.ok((select data ->> 'ownerId' from records where id = 'h_hand') = '00000000-0000-0000-0000-00000000000f', 'their horse now belongs to their account');

select tests.ok(tests.refused($q$delete from records where (kind = 'users' and id = '00000000-0000-0000-0000-00000000000f') or kind = 'lessons'$q$),
  'leaving can''t be used to sneak past the checks in the same request');
select tests.ok((select count(*) from records where kind = 'lessons') = 1, 'the lesson is still there');

-- Leaving: the person's record goes, and with it their membership. Their name is kept for old invoices.
select tests.login('00000000-0000-0000-0000-00000000000c');
delete from records where kind = 'horses' and id = 'h1';
delete from records where kind = 'users' and id = '00000000-0000-0000-0000-00000000000c';
select tests.ok((select count(*) from memberships where yard_id = 'y_test') = 0, 'after leaving, they''re no longer a member');
select tests.ok((select count(*) from records) = 0, 'after leaving, they see nothing of the yard');
select tests.logout();
select tests.ok((select former ->> '00000000-0000-0000-0000-00000000000c' from yards where id = 'y_test') = 'Olly', 'their name is kept for old invoices');
select tests.ok((select count(*) from records where kind = 'invoices' and id = 'i1') = 1, 'their invoice stays with the yard');

-- A yard its owner removed is deleted for good after its 7 days.
update yards set settings = settings || '{"closing":{"deleteOn":"2000-01-01"}}' where id = 'y_other';
select tests.ok(public.purge_closed_yards() = 1, 'closed yards are deleted when their time is up');
select tests.ok(not exists (select 1 from yards where id = 'y_other'), 'and they are gone');

-- Deleting your own account.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000011', 'runs@example.com', now()),
  ('00000000-0000-0000-0000-000000000012', 'goes@example.com', now());
select tests.login('00000000-0000-0000-0000-000000000011');
select public.create_yard('y_del', '{"name":"Delete Yard"}', '{"code":"DELYARD","staffCode":"STAFF-222222","referralCode":"HH-222222"}',
  '[{"kind":"users","id":"00000000-0000-0000-0000-000000000011","data":{"name":"Rita","role":"yard"}}]');
select tests.ok(public.delete_my_account() like 'You run Delete Yard.%', 'someone who runs a yard must remove it first');
select tests.logout();
select tests.ok(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000011'), 'so their account stays');
select tests.login('00000000-0000-0000-0000-000000000012');
select public.join_yard('DELYARD', 'Gus', '');
insert into records (yard_id, kind, id, data) values
  ('y_del', 'horses', 'h_gus', '{"name":"Dot","ownerId":"00000000-0000-0000-0000-000000000012"}'),
  ('y_del', 'visits', 'v_gus', '{"horseId":"h_gus","kind":"Farrier"}'),
  ('y_del', 'serviceRequests', 's_gus', '{"ownerId":"00000000-0000-0000-0000-000000000012","horseId":"h_gus"}');
select tests.login('00000000-0000-0000-0000-000000000011');
insert into records (yard_id, kind, id, data) values
  ('y_del', 'invoices', 'i_gus', '{"ownerId":"00000000-0000-0000-0000-000000000012","number":"9"}'),
  ('y_del', 'lessons', 'l_gus', '{"date":"2099-01-01","time":"10:00","booking":{"ownerId":"00000000-0000-0000-0000-000000000012","invoiced":false}}');
select tests.login('00000000-0000-0000-0000-000000000012');
select tests.ok(public.delete_my_account() is null, 'a horse owner deletes their account');
select tests.logout();
select tests.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000012'), 'their login is gone');
select tests.ok(not exists (select 1 from memberships where user_id = '00000000-0000-0000-0000-000000000012'), 'they belong to no yard');
select tests.ok(not exists (select 1 from records where id in ('h_gus', 'v_gus', 's_gus', '00000000-0000-0000-0000-000000000012')),
  'their horse, its visits, their requests and their record are gone');
select tests.ok(exists (select 1 from records where id = 'i_gus'), 'their invoice stays with the yard');
select tests.ok((select former ->> '00000000-0000-0000-0000-000000000012' from yards where id = 'y_del') = 'Gus', 'with their name kept');
select tests.ok(not (select data ? 'booking' from records where id = 'l_gus'), 'their future lesson is cancelled');
select tests.ok(exists (select 1 from records where yard_id = 'y_del' and kind = 'notifications'
  and owner_id = '00000000-0000-0000-0000-000000000011' and data ->> 'title' = 'Gus deleted their account'), 'the yard owner is told');
update yards set settings = settings || '{"closing":{"deleteOn":"2099-01-01"}}' where id = 'y_del';
select tests.login('00000000-0000-0000-0000-000000000011');
select tests.ok(public.delete_my_account() is null, 'once their yard is being removed, its owner can delete their account');
select tests.logout();
select tests.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000011'), 'and their login is gone');
select tests.ok(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000e'), 'nobody else''s login is touched');
select tests.ok(public.delete_my_account() = 'Log in first.', 'it needs someone signed in');

-- Notice: a horse owner being removed has 7 days, which they can't change, and is then taken out.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000021', 'nora@example.com', now()),
  ('00000000-0000-0000-0000-000000000022', 'ned@example.com', now()),
  ('00000000-0000-0000-0000-000000000023', 'nell@example.com', now());
select tests.login('00000000-0000-0000-0000-000000000021');
select public.create_yard('y_note', '{"name":"Notice Yard"}', '{"code":"NOTEYARD","staffCode":"STAFF-333333","referralCode":"HH-333333"}',
  '[{"kind":"users","id":"00000000-0000-0000-0000-000000000021","data":{"name":"Nora","role":"yard"}}]');
select tests.login('00000000-0000-0000-0000-000000000023');
select public.join_yard('NOTEYARD', 'Nell', '');
insert into records (yard_id, kind, id, data) values ('y_note', 'horses', 'h_nell', '{"name":"Fern","ownerId":"00000000-0000-0000-0000-000000000023"}');
select tests.login('00000000-0000-0000-0000-000000000022');
select public.join_yard('NOTEYARD', 'Ned', '');
insert into records (yard_id, kind, id, data) values
  ('y_note', 'horses', 'h_ned', '{"name":"Teasel","ownerId":"00000000-0000-0000-0000-000000000022"}'),
  ('y_note', 'visits', 'v_ned', '{"horseId":"h_ned","kind":"Farrier"}'),
  ('y_note', 'serviceRequests', 's_ned', '{"ownerId":"00000000-0000-0000-0000-000000000022","horseId":"h_ned","serviceId":"sv1","status":"Requested"}');
select tests.login('00000000-0000-0000-0000-000000000021');
insert into records (yard_id, kind, id, data) values
  ('y_note', 'serviceRequests', 's_billed', '{"ownerId":"00000000-0000-0000-0000-000000000022","horseId":"h_ned","serviceId":"sv1","invoiced":true}'),
  ('y_note', 'invoices', 'i_ned', '{"ownerId":"00000000-0000-0000-0000-000000000022","number":"12"}'),
  ('y_note', 'lessons', 'l_ned', '{"date":"2099-01-01","time":"10:00","booking":{"ownerId":"00000000-0000-0000-0000-000000000022","invoiced":false}}');
update records set data = data || '{"notice":{"from":"2098-12-25","until":"2099-01-01","canRequest":false}}'
  where yard_id = 'y_note' and kind = 'users' and id = '00000000-0000-0000-0000-000000000022';
select tests.login('00000000-0000-0000-0000-000000000022');
select tests.ok((select data -> 'notice' ->> 'until' from records where kind = 'users' and id = '00000000-0000-0000-0000-000000000022') = '2099-01-01',
  'someone on notice sees when they leave');
update records set data = (data - 'notice') || '{"phone":"07711"}' where kind = 'users' and id = '00000000-0000-0000-0000-000000000022';
select tests.ok((select data ->> 'phone' = '07711' and data -> 'notice' ->> 'until' = '2099-01-01' from records
  where kind = 'users' and id = '00000000-0000-0000-0000-000000000022'), 'they can change their details but not end their notice');
update records set data = jsonb_set(data, '{notice}', '{"until":"2199-01-01","canRequest":true}')
  where kind = 'users' and id = '00000000-0000-0000-0000-000000000022';
select tests.ok((select data -> 'notice' ->> 'until' = '2099-01-01' and data -> 'notice' ->> 'canRequest' = 'false' from records
  where kind = 'users' and id = '00000000-0000-0000-0000-000000000022'), 'or put it off, or turn extras back on');
select tests.ok(tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_note', 'serviceRequests', 's_more', '{"ownerId":"00000000-0000-0000-0000-000000000022","horseId":"h_ned"}')$q$),
  'with extras turned off they can''t ask for one');
select tests.ok(tests.refused($q$update records set data = data || '{"serviceId":"sv2"}' where kind = 'serviceRequests' and id = 's_ned'$q$),
  'or swap one they''ve asked for');
select tests.ok(not tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_note', 'careRequests', 'c_ned', '{"ownerId":"00000000-0000-0000-0000-000000000022","horseId":"h_ned","keepIn":true}')$q$),
  'they can still tell the yard to keep their horse in');
select tests.ok(public.end_notices() = 0, 'nobody is taken out before their time is up');
select tests.ok(tests.refused('select public.hh_end_notices(null)'), 'the job for every yard isn''t for the app');
select tests.login('00000000-0000-0000-0000-000000000023');
update records set data = data || '{"notice":{"until":"2000-01-01"}}' where kind = 'users' and id = '00000000-0000-0000-0000-000000000023';
select tests.ok((select not data ? 'notice' from records where kind = 'users' and id = '00000000-0000-0000-0000-000000000023'),
  'a horse owner can''t give themselves notice');
select tests.login('00000000-0000-0000-0000-000000000021');
update records set data = jsonb_set(data, '{notice,canRequest}', 'true')
  where yard_id = 'y_note' and kind = 'users' and id = '00000000-0000-0000-0000-000000000022';
select tests.login('00000000-0000-0000-0000-000000000022');
select tests.ok(not tests.refused($q$insert into records (yard_id, kind, id, data) values ('y_note', 'serviceRequests', 's_more', '{"ownerId":"00000000-0000-0000-0000-000000000022","horseId":"h_ned"}')$q$),
  'once the yard turns extras back on they can ask');
select tests.login('00000000-0000-0000-0000-000000000021');
update records set data = jsonb_set(data, '{notice,until}', '"2000-01-01"')
  where yard_id = 'y_note' and kind = 'users' and id = '00000000-0000-0000-0000-000000000022';
select tests.login('00000000-0000-0000-0000-00000000000e');
select tests.ok(public.end_notices() = 0, 'someone from another yard doesn''t touch it');
select tests.login('00000000-0000-0000-0000-000000000022');
select tests.ok(public.end_notices() = 1, 'when the time is up they''re taken out, even by their own app');
select tests.ok((select count(*) from records) = 0, 'and see nothing of the yard');
select tests.logout();
select tests.ok(not exists (select 1 from records where yard_id = 'y_note' and id in ('h_ned', 'v_ned', 's_ned', 's_more', 'c_ned', '00000000-0000-0000-0000-000000000022')),
  'their horse, visits, requests and record are gone');
select tests.ok((select count(*) from records where id in ('i_ned', 's_billed')) = 2, 'what''s been billed stays');
select tests.ok((select former ->> '00000000-0000-0000-0000-000000000022' from yards where id = 'y_note') = 'Ned', 'with their name');
select tests.ok(not (select data ? 'booking' from records where id = 'l_ned'), 'their lesson is free again');
select tests.ok(exists (select 1 from records where id = 'h_nell') and exists (select 1 from memberships where yard_id = 'y_note' and user_id = '00000000-0000-0000-0000-000000000023'),
  'nobody else is touched');

select tests.ok(true, 'ALL CHECKS PASSED');
rollback;
