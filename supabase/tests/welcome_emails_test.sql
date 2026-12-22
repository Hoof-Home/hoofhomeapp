-- Checks the welcome emails (20261222000000_welcome_emails.sql): each person is sent to Loops once per role, with the
-- right details, and trouble with Loops never stops anyone joining.
-- Run it like permissions_test.sql, against a throwaway database with every migration applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/welcome_emails_test.sql
-- Everything is rolled back at the end, so nothing is really sent: requests only go once a change is saved.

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
-- The request waiting to go to Loops for this email address and event.
create function tests.queued(p_email text, p_event text) returns setof net.http_request_queue language sql as $$
  select * from net.http_request_queue
  where convert_from(body, 'utf8')::jsonb ->> 'email' = p_email and convert_from(body, 'utf8')::jsonb ->> 'eventName' = p_event;
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'w-yard@example.com', now(), '{"name":"Yasmin Hall"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'w-rider@example.com', now(), '{"name":"  Rory "}'),
  ('00000000-0000-0000-0000-0000000000b3', 'w-staff@example.com', now(), '{}'),
  ('00000000-0000-0000-0000-0000000000b4', 'w-unconfirmed@example.com', null, '{"name":"Una"}'),
  ('00000000-0000-0000-0000-0000000000b5', 'w-early@example.com', now(), '{"name":"Early"}'),
  ('00000000-0000-0000-0000-0000000000b6', 'w-late@example.com', now(), '{"name":"Late"}'),
  ('00000000-0000-0000-0000-0000000000b7', 'w-invited@example.com', now(), '{"name":"Ivy Invited"}');

delete from vault.secrets where name = 'loops_api_key';

-- No key yet: joining works and nothing is sent.
select tests.login('00000000-0000-0000-0000-0000000000b5');
select public.create_yard('y_w0', '{"name":"Early Yard"}', '{"code":"WELCOMEZERO"}', '[]');
select tests.logout();
select tests.ok(exists (select 1 from public.memberships where yard_id = 'y_w0'), 'without a key, setting up a yard works');
select tests.ok(not exists (select 1 from tests.queued('w-early@example.com', 'yardOwnerSignedUp')), 'without a key, nothing is sent');

select vault.create_secret('test-key', 'loops_api_key');

-- A yard owner.
select tests.login('00000000-0000-0000-0000-0000000000b1');
select public.create_yard('y_w1', '{"name":"Welcome \"Top\" Yard"}', '{"code":"WELCOMEONE","staffCode":"STAFF-WELCOME"}', '[]');
select tests.logout();
select tests.ok((select count(*) = 1 from tests.queued('w-yard@example.com', 'yardOwnerSignedUp')), 'a yard owner is sent once');
select tests.ok((select convert_from(body, 'utf8')::jsonb = '{"email":"w-yard@example.com","eventName":"yardOwnerSignedUp","firstName":"Yasmin","yardName":"Welcome \"Top\" Yard"}'
                   and url = 'https://app.loops.so/api/v1/events/send' and headers ->> 'Authorization' = 'Bearer test-key'
                   and length(headers ->> 'Idempotency-Key') <= 100
                 from tests.queued('w-yard@example.com', 'yardOwnerSignedUp')), 'with their first name, yard and the key');

-- A second yard: no second welcome.
select tests.login('00000000-0000-0000-0000-0000000000b1');
select public.create_yard('y_w2', '{"name":"Second Yard"}', '{"code":"WELCOMETWO"}', '[]');
select tests.logout();
select tests.ok((select count(*) = 1 from tests.queued('w-yard@example.com', 'yardOwnerSignedUp')), 'a second yard sends nothing more');

-- A horse owner, who leaves and comes back.
select tests.login('00000000-0000-0000-0000-0000000000b2');
select public.join_yard('welcomeone', 'Rory', '');
select tests.logout();
select tests.ok((select convert_from(body, 'utf8')::jsonb ->> 'firstName' = 'Rory' from tests.queued('w-rider@example.com', 'horseOwnerSignedUp')),
  'a horse owner is sent');
delete from public.memberships where user_id = '00000000-0000-0000-0000-0000000000b2';
delete from public.records where kind = 'users' and id = '00000000-0000-0000-0000-0000000000b2';
select tests.login('00000000-0000-0000-0000-0000000000b2');
select public.join_yard('WELCOMEONE', 'Rory', '');
select tests.logout();
select tests.ok((select count(*) = 1 from tests.queued('w-rider@example.com', 'horseOwnerSignedUp')), 'coming back sends nothing more');

-- Staff, with no name on their account.
select tests.login('00000000-0000-0000-0000-0000000000b3');
select public.join_yard('STAFF-WELCOME', '', '');
select tests.logout();
select tests.ok((select not (convert_from(body, 'utf8')::jsonb ? 'firstName') from tests.queued('w-staff@example.com', 'staffJoined')),
  'staff are sent, and an empty name is left out');

-- Someone the yard owner added by hand, who then signs up.
select set_config('hh.trusted', 'on', true);
insert into public.records (yard_id, kind, id, data) values
  ('y_w1', 'users', 'u_ivy', '{"id":"u_ivy","name":"Ivy","role":"owner","email":"w-invited@example.com","phone":""}');
select set_config('hh.trusted', '', true);
select tests.login('00000000-0000-0000-0000-0000000000b7');
select public.claim_invites();
select tests.logout();
select tests.ok((select count(*) = 1 from tests.queued('w-invited@example.com', 'horseOwnerSignedUp')), 'someone added by hand is sent when they sign up');

-- An address that isn't confirmed.
select tests.login('00000000-0000-0000-0000-0000000000b4');
select public.join_yard('WELCOMEONE', 'Una', '');
select tests.logout();
select tests.ok(not exists (select 1 from tests.queued('w-unconfirmed@example.com', 'horseOwnerSignedUp')), 'an unconfirmed address is never sent');

-- The app can't see the list.
select tests.login('00000000-0000-0000-0000-0000000000b1');
select tests.ok(tests.fails('select * from public.welcome_events'), 'the app cannot read who was welcomed');
select tests.ok(tests.fails('select * from vault.decrypted_secrets'), 'the app cannot read the key');
select tests.logout();

-- Sending breaks: joining still works, and they're not marked as welcomed.
alter table public.welcome_events rename column request_id to broken;
select tests.login('00000000-0000-0000-0000-0000000000b6');
select public.join_yard('WELCOMEONE', 'Late', '');
select tests.logout();
select tests.ok(exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-0000000000b6'), 'if sending fails, joining still works');
select tests.ok(not exists (select 1 from public.welcome_events where user_id = '00000000-0000-0000-0000-0000000000b6'), 'and they are not marked as welcomed');

rollback;
