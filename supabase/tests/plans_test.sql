-- Checks what yards pay Hoof & Home (20270101000000_yard_plans.sql): that a yard is asked for the right money, once, and that
-- it stops when it should.
-- Only `npm test -- rules` can run this one, as it has a stand-in for Stripe (tests/support/stripe.sql). It must never be run
-- on a real project, where Stripe would be the real one, so it stops if the stand-in isn't there.
-- Everything is rolled back at the end.

begin;

do $$
begin
  if to_regclass('stripe.things') is null then
    raise exception 'This needs the tests’ stand-in for Stripe. Run it with: npm test -- rules';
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
create function tests.day(p text) returns void language sql as $$ select set_config('tests.today', p, true) $$;
create function tests.key(p text) returns void language sql as $$ select set_config('tests.stripe_key', p, true) $$;

-- What a yard owner would do and see, whoever is asking.
create function tests.owner(p_yard text) returns uuid language sql security definer as $$
  select user_id from public.memberships where yard_id = p_yard and role = 'yard' $$;
create function tests.plan(p_yard text, p_fresh boolean default true) returns jsonb language plpgsql as $$
declare
  a jsonb;
begin
  perform tests.login(tests.owner(p_yard));
  a := public.yard_plan(p_yard, p_fresh);
  perform tests.logout();
  return a;
end;
$$;
create function tests.pay(p_yard text) returns jsonb language plpgsql as $$
declare
  a jsonb;
begin
  perform tests.login(tests.owner(p_yard));
  a := public.pay_for_yard(p_yard, 'https://app.example/paid', 'https://app.example/yard-settings?tab=Subscription');
  perform tests.logout();
  return a;
end;
$$;
-- Opens the payment page and puts a card in.
create function tests.pay_and_finish(p_yard text) returns jsonb language plpgsql as $$
begin
  perform tests.pay(p_yard);
  perform stripe.finish((select session_id from public.yard_plans where yard_id = p_yard));
  return tests.plan(p_yard, false);
end;
$$;
-- The yard's settings, and its subscription as Stripe has it.
create function tests.yard(p_yard text) returns jsonb language sql as $$ select settings from public.yards where id = p_yard $$;
create function tests.sub(p_yard text) returns jsonb language sql as $$
  select data from stripe.things where kind = 'subscriptions' and data -> 'metadata' ->> 'yard_id' = p_yard order by made desc limit 1 $$;
create function tests.asked(p_what text) returns bigint language sql as $$
  select count(*) from stripe.asked where what like p_what $$;
create function tests.told(p_yard text, p_key text) returns text language sql as $$
  select data ->> 'title' || ': ' || (data ->> 'body') from public.records
    where yard_id = p_yard and kind = 'notifications' and data ->> 'key' = p_key $$;
grant execute on all functions in schema tests to anon, authenticated;

-- Four yards, with staff and a horse owner at the first. The person who runs the third is one of Hoof & Home's admins, and
-- runs the fourth as well.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000b1', 'ash@example.com', now()),
  ('00000000-0000-0000-0000-0000000000b2', 'birch@example.com', now()),
  ('00000000-0000-0000-0000-0000000000b3', 'cedar@example.com', now()),
  ('00000000-0000-0000-0000-0000000000b4', 'staff@example.com', now()),
  ('00000000-0000-0000-0000-0000000000b5', 'rider@example.com', now());
insert into public.app_admins (user_id) values ('00000000-0000-0000-0000-0000000000b3');
select tests.login('00000000-0000-0000-0000-0000000000b1');
select public.create_yard('y_ash', '{"name":"Ash & Co’s Yard"}', '{"code":"ASHYARD","staffCode":"STAFF-201","referralCode":"HH-201"}', '[]');
select tests.login('00000000-0000-0000-0000-0000000000b2');
select public.create_yard('y_birch', '{"name":"Birch Farm"}', '{"code":"BIRCHFARM","staffCode":"STAFF-202","referralCode":"HH-202"}', '[]');
select tests.login('00000000-0000-0000-0000-0000000000b3');
select public.create_yard('y_cedar', '{"name":"Cedar Stables"}', '{"code":"CEDARS","staffCode":"STAFF-203","referralCode":"HH-203"}', '[]');
select public.create_yard('y_dogwood', '{"name":"Dogwood"}', '{"code":"DOGWOOD","staffCode":"STAFF-204","referralCode":"HH-204"}', '[]');
select tests.login('00000000-0000-0000-0000-0000000000b4');
select public.join_yard('STAFF-201', 'Sam', '');
select tests.login('00000000-0000-0000-0000-0000000000b5');
select public.join_yard('ASHYARD', 'Rory', '');
select tests.logout();

-- Before Stripe is connected.
select tests.day('2027-01-05');
select tests.ok(tests.plan('y_ash') = '{"on": false}', 'without a Stripe key, payments aren’t open');
select tests.ok(tests.pay('y_ash') ->> 'problem' like 'Payments aren’t open yet%', 'and nobody can pay');
select tests.key('pk_' || 'live_tests');
select tests.ok(public.hh_payments() = 'wrong' and tests.plan('y_ash') = '{"on": false}', 'the wrong kind of key doesn’t open them');
select tests.ok(tests.asked('%') = 0, 'so Stripe hasn’t been asked anything');

-- Before the price starts.
select tests.key('sk_' || 'live_tests' || chr(10)); -- copied with the end of the line
select tests.day('2026-12-31');
select tests.ok(public.hh_payments() = 'live' and tests.plan('y_ash') = '{"on": true}', 'with the key, payments are open');
select tests.ok(tests.pay('y_ash') ->> 'problem' = 'It’s free until 1 January, so there’s nothing to set up yet.', 'nobody can pay before 1 January');
select tests.ok(tests.asked('POST%') = 0, 'so Stripe still hasn’t been asked for money');

-- Who can see it and pay.
select tests.key('sk_' || 'live_tests');
select tests.day('2027-01-01');
select tests.login('00000000-0000-0000-0000-0000000000b4');
select tests.ok(tests.fails($q$select public.yard_plan('y_ash')$q$), 'staff can’t see what the yard pays');
select tests.ok(public.pay_for_yard('y_ash', 'https://a.example/', 'https://a.example/') ? 'problem', 'staff can’t pay');
select tests.login('00000000-0000-0000-0000-0000000000b5');
select tests.ok(tests.fails($q$select public.yard_plan('y_ash')$q$), 'nor can horse owners');
select tests.ok((select count(*) from public.yard_codes) = 0, 'or read it with the yard’s codes');
select tests.login('00000000-0000-0000-0000-0000000000b2');
select tests.ok(tests.fails($q$select public.yard_plan('y_ash')$q$)
  and public.pay_for_yard('y_ash', 'https://a.example/', 'https://a.example/') ? 'problem'
  and public.manage_yard_plan('y_ash', 'https://a.example/') ? 'problem', 'another yard’s owner can’t either');
select tests.ok(tests.fails('select * from public.yard_plans'), 'the app can’t read which of Stripe’s customers anyone is');
select tests.ok(tests.fails('select public.hh_stripe_key()') and tests.fails($q$select public.hh_stripe('GET', 'prices')$q$)
  and tests.fails($q$select public.hh_plan_save('y_birch', '{}')$q$) and tests.fails($q$select public.hh_thank_referrer('y_birch')$q$),
  'nor use the key, or say that a yard has paid');
select tests.ok(tests.fails('select public.check_plans()'), 'only admins can check every yard');
update public.yard_codes set plan = '{"on": true, "state": "paying"}';
select tests.ok((select plan from public.yard_codes) is distinct from '{"on": true, "state": "paying"}', 'a yard can’t say it has paid');
select tests.ok(public.pay_for_yard('y_birch', 'javascript:alert(1)', 'https://a.example/') ? 'problem', 'only web pages can be come back to');
select tests.logout();
set local role anon;
select tests.ok(tests.fails($q$select public.yard_plan('y_ash')$q$) and tests.fails('select public.check_plans()')
  and tests.fails($q$select public.pay_for_yard('y_ash', 'https://a.example/', 'https://a.example/')$q$), 'nor can anyone who isn’t signed in');
reset role;

-- Opening the payment page.
select tests.day('2027-01-05');
select tests.ok(tests.pay('y_ash') ->> 'url' like 'https://checkout.stripe.com/%', 'a yard owner is sent to Stripe’s payment page');
select tests.ok((select data ->> 'unit_amount' = '1000' and data ->> 'currency' = 'gbp' and data ->> 'recurring[interval]' = 'month'
  from stripe.things where kind = 'prices'), 'for £10 a month');
create temp table page as select fields as f from stripe.asked where what = 'POST checkout/sessions';
select tests.ok((select f ->> 'customer_email' = 'ash@example.com' and f ->> 'subscription_data[metadata][yard_id]' = 'y_ash'
    and f ->> 'subscription_data[description]' = 'Hoof & Home for Ash & Co’s Yard' and f ->> 'line_items[0][quantity]' = '1' from page),
  'which knows who they are and which yard it’s for');
select tests.ok((select f ->> 'success_url' = 'https://app.example/paid' and f ->> 'cancel_url' = 'https://app.example/yard-settings?tab=Subscription'
    and not f ? 'subscription_data[trial_end]' from page), 'and comes back to the app, with the first £10 due today');
select tests.ok(tests.plan('y_ash') = '{"on": true}', 'just opening it changes nothing');

-- Pressing it again.
create temp table first as select session_id as id from public.yard_plans where yard_id = 'y_ash';
select tests.pay('y_ash');
select tests.ok((select data ->> 'status' from stripe.things where id = (select id from first)) = 'expired'
  and (select count(*) from stripe.things where kind = 'session' and data ->> 'status' = 'open') = 1, 'opening it again closes the first page, so only one can be paid on');
select tests.ok((select count(*) from stripe.things where kind = 'prices') = 1, 'the price is only made once');

-- Paying.
select stripe.finish((select session_id from public.yard_plans where yard_id = 'y_ash'));
select tests.ok(tests.plan('y_ash', false) = '{"on": true, "state": "paying", "next": "2027-02-05", "since": "2027-01-05"}',
  'once they’ve paid, the yard is paying, and next pays a month later');
select tests.ok(tests.sub('y_ash') ->> 'trial_end' is null, 'with no free months it hasn’t earned');
select tests.ok(tests.pay('y_ash') = '{"done": "Your payments are already set up"}' and (select count(*) from stripe.things where kind = 'subscriptions') = 1,
  'they can’t pay twice');
delete from stripe.asked;
select tests.plan('y_ash', false);
select tests.ok(tests.asked('%') = 0, 'Stripe isn’t asked again straight away');
update public.yard_plans set checked_at = now() - interval '13 hours' where yard_id = 'y_ash';
select tests.plan('y_ash', false);
select tests.ok(tests.asked('%') = 1, 'but it is the next day');

-- Paid on a page they'd left open, on the way to opening another.
select tests.pay('y_birch');
select stripe.finish((select session_id from public.yard_plans where yard_id = 'y_birch'));
select tests.ok(tests.pay('y_birch') ? 'done' and tests.plan('y_birch') ->> 'state' = 'paying', 'a payment they’ve just made is noticed before they’re asked for another');

-- When Stripe can't be reached.
select set_config('tests.stripe_down', 'yes', true);
select tests.ok(tests.plan('y_ash') ->> 'state' = 'paying', 'if Stripe can’t be reached, it’s as it was last known to be');
select tests.ok(tests.pay('y_ash') ->> 'problem' = 'We couldn’t open the payment page just now. Try again in a few minutes.', 'and a yard owner is asked to try again');
select tests.ok(tests.pay('y_cedar') ->> 'problem' like '%(Operation timed out%', 'an admin is told why');
select tests.ok(public.check_plans() ->> 'problem' like 'Operation timed out%', 'and so is whoever checks every yard');
select set_config('tests.stripe_down', '', true);

-- A payment that fails.
select tests.day('2027-02-05');
select stripe.payment_fails('y_ash');
select tests.ok(tests.plan('y_ash') ->> 'state' = 'late', 'a payment that fails shows');
select tests.ok(tests.pay('y_ash') ->> 'url' like 'https://billing.stripe.com/%', 'and is put right on the page for changing the card, not by paying again');
select stripe.payment_works('y_ash');
select tests.ok(tests.plan('y_ash') = '{"on": true, "state": "paying", "next": "2027-03-05", "since": "2027-01-05"}', 'once it’s paid, all’s well again');

-- Managing it.
select tests.login('00000000-0000-0000-0000-0000000000b1');
select tests.ok(public.manage_yard_plan('y_ash', 'https://app.example/yard-settings') ->> 'url' like 'https://billing.stripe.com/%', 'they can change their card, see receipts and stop');
select tests.logout();
select tests.ok((select count(*) from stripe.things where kind = 'billing_portal/configurations') = 1, 'the page for that is only set up once');
select tests.ok((select fields ->> 'features[subscription_cancel][mode]' = 'at_period_end' from stripe.asked where what = 'POST billing_portal/configurations'), 'stopping keeps what they’ve paid for');
select stripe.they_stop('y_ash');
select tests.ok(tests.plan('y_ash') @> '{"state": "ending", "next": "2027-03-05"}', 'stopping shows when it ends');

-- Removing the yard, and keeping it after all.
update public.yards set settings = settings || '{"closing":{"deleteOn":"2027-02-12"}}' where id in ('y_ash', 'y_birch');
select tests.ok(tests.plan('y_birch') ->> 'state' = 'ending' and tests.sub('y_birch') ->> 'cancel_at' is not null, 'removing a yard stops its payments');
select tests.ok(tests.pay('y_birch') ->> 'problem' like 'This yard is being removed%', 'and it isn’t asked for more');
select tests.plan('y_ash');
update public.yards set settings = settings - 'closing' where id in ('y_ash', 'y_birch');
select tests.ok(tests.plan('y_birch') ->> 'state' = 'paying' and tests.sub('y_birch') ->> 'cancel_at' is null, 'keeping it starts them again');
select tests.ok(tests.plan('y_ash') ->> 'state' = 'ending', 'but not if they had already stopped them themselves');

-- Removing it when the last payment didn't go through.
select stripe.payment_fails('y_birch');
update public.yards set settings = settings || '{"closing":{"deleteOn":"2027-02-12"}}' where id = 'y_birch';
select tests.plan('y_birch');
select tests.ok(tests.sub('y_birch') ->> 'cancel_at' is not null and tests.sub('y_birch') -> 'latest_invoice' ->> 'auto_advance' = 'false',
  'a payment that failed isn’t tried again once they’re leaving');
update public.yards set settings = settings - 'closing' where id = 'y_birch';
select tests.ok(tests.plan('y_birch') ->> 'state' = 'late' and tests.sub('y_birch') ->> 'cancel_at' is null
  and tests.sub('y_birch') -> 'latest_invoice' ->> 'auto_advance' = 'true', 'but it is if they stay');
select stripe.payment_works('y_birch');
select tests.ok(tests.plan('y_birch') ->> 'state' = 'paying', 'and then all’s well again');

-- A promotion code for some free months.
select tests.day('2027-03-05');
select stripe.code_makes_it_free('y_birch');
select tests.ok(tests.plan('y_birch') = '{"on": true, "state": "paying", "next": "2027-04-05"}', 'a month that a code makes free isn’t one it’s paying for');
select tests.day('2027-04-05');
select stripe.payment_works('y_birch');
select tests.ok(tests.plan('y_birch') = '{"on": true, "state": "paying", "next": "2027-05-05", "since": "2027-04-05"}', 'and once the code runs out, it’s paying from then');
select tests.day('2027-05-05');
select stripe.payment_works('y_birch');
select tests.ok(tests.plan('y_birch') = '{"on": true, "state": "paying", "next": "2027-06-05", "since": "2027-04-05"}', 'which doesn’t move on with each month');

-- Starting again once it has ended.
select tests.day('2027-03-05');
select stripe.it_ends('y_ash');
select tests.ok(tests.plan('y_ash') @> '{"state": "ended", "next": "2027-03-05"}', 'and then it has ended');
select tests.day('2027-04-10');
select tests.ok(tests.pay_and_finish('y_ash') = '{"on": true, "state": "paying", "next": "2027-05-10", "since": "2027-04-10"}', 'they can start again');
select tests.ok((select count(distinct data ->> 'customer') from stripe.things where kind = 'subscriptions' and data -> 'metadata' ->> 'yard_id' = 'y_ash') = 1, 'as the same customer');

-- Telling another yard: Cedar uses Ash's code, and Ash gets its free months when Cedar pays.
select tests.login('00000000-0000-0000-0000-0000000000b3');
select tests.ok(public.apply_referral('y_dogwood', 'HH-203') ->> 'problem' like 'That’s your own%', 'someone’s second yard can’t earn their first one free months');
select tests.ok(public.apply_referral('y_cedar', 'hh-201', 120) ->> 'done' = 'Thanks! Ash & Co’s Yard gets 3 months free when you make your first payment.', 'a yard can use another’s code');
select tests.logout();
select tests.ok(tests.yard('y_ash') -> 'subscription' -> 'referrals' -> 0 @> '{"yardId": "y_cedar", "name": "Cedar Stables", "date": "2027-04-10", "waiting": true}'
  and not tests.yard('y_ash') -> 'subscription' ? 'freeUntil', 'which earns nothing until it pays');
select tests.ok(tests.told('y_ash', 'referral:y_cedar') = 'Cedar Stables used your code: When they make their first payment, your next 3 months are free. Thank you for spreading the word!', 'the other yard is told');
select tests.pay_and_finish('y_cedar');
select tests.ok(tests.yard('y_ash') -> 'subscription' ->> 'freeUntil' = '2027-08-10', 'when it pays, the other yard gets 3 months, not however many the app asked for');
select tests.ok(tests.yard('y_ash') -> 'subscription' -> 'referrals' -> 0 = '{"yardId": "y_cedar", "name": "Cedar Stables", "date": "2027-04-10"}', 'and it isn’t waiting any more');
select tests.ok(tests.told('y_ash', 'referral-paid:y_cedar') = 'You’ve earned 3 months free: Cedar Stables made its first payment. Yours are free until 10 Aug 2027.', 'they’re told that too');
select tests.ok(tests.sub('y_ash') @> '{"status": "trialing"}' and (select plan ->> 'next' from public.yard_codes where yard_id = 'y_ash') = '2027-08-10', 'Stripe takes nothing until then, without anyone opening the app');
select tests.ok(tests.plan('y_ash') = '{"on": true, "state": "paying", "next": "2027-08-10", "since": "2027-08-10"}', 'and checking again adds no more');
select tests.day('2027-05-10');
select stripe.payment_works('y_cedar');
select tests.plan('y_cedar');
select tests.ok(tests.yard('y_ash') -> 'subscription' ->> 'freeUntil' = '2027-08-10', 'nor do its later payments');

-- Setting up with free months to come: nothing's taken, and nobody's thanked, until there's a real payment.
update public.yards set settings = settings || '{"subscription":{"freeUntil":"2027-07-01","referredBy":"y_birch","referredByName":"Birch Farm"}}' where id = 'y_dogwood';
update public.yards set settings = settings || '{"subscription":{"referrals":[{"yardId":"y_old","name":"Old","date":"2026-12-01"},{"yardId":"y_dogwood","name":"Dogwood","date":"2027-05-10","waiting":true}]}}' where id = 'y_birch';
select tests.day('2027-06-29');
select tests.ok(tests.pay('y_dogwood') ->> 'problem' = 'You’re free until 1 July. Come back then to set up your payment.', 'Stripe can’t put a payment off by a day or two, so they’re asked to come back');
select tests.day('2027-05-10');
select tests.ok(tests.pay_and_finish('y_dogwood') = '{"on": true, "state": "paying", "next": "2027-07-01", "since": "2027-07-01"}', 'a yard with free months pays when they’re over');
select tests.ok(not tests.yard('y_birch') -> 'subscription' ? 'freeUntil', 'which doesn’t count as its first payment');
select tests.day('2027-07-01');
select stripe.payment_works('y_dogwood');
select tests.day('2027-07-02');
select public.check_plans();
select tests.ok(tests.yard('y_birch') -> 'subscription' ->> 'freeUntil' = '2027-10-02', 'until it is one, which is noticed even if nobody opens the app');
select tests.ok(tests.yard('y_birch') -> 'subscription' -> 'referrals' -> 0 ->> 'name' = 'Old' and jsonb_array_length(tests.yard('y_birch') -> 'subscription' -> 'referrals') = 2, 'and the others it told are still there');

-- Free months can't be more than two years away, as far as Stripe goes.
update public.yards set settings = jsonb_set(settings, '{subscription,freeUntil}', '"2030-01-01"') where id = 'y_birch';
select tests.ok(tests.plan('y_birch') ->> 'next' = to_char(date '2027-07-02' + 729, 'YYYY-MM-DD'), 'a great many free months are put with Stripe as far ahead as it goes');

-- Each night: a failed payment nobody has seen, a yard that has been deleted, and someone else's subscription.
select stripe.payment_fails('y_cedar');
select stripe.make('subscriptions', 'sub_', '{"status": "active", "metadata": {"yard_id": "y_elsewhere"}}');
select tests.ok(tests.sub('y_dogwood') ->> 'status' = 'active', '(Dogwood is paying)');
select set_config('hh.trusted', 'on', true);
delete from public.yards where id = 'y_dogwood';
select set_config('hh.trusted', '', true);
select tests.ok((public.check_plans() ->> 'changed')::int = 1, 'one yard isn’t as it was');
select tests.ok((select plan ->> 'state' from public.yard_codes where yard_id = 'y_cedar') = 'late', 'the one whose payment failed');
select tests.ok(tests.sub('y_dogwood') ->> 'cancel_at' is not null and not exists (select 1 from public.yard_plans where yard_id = 'y_dogwood'), 'a deleted yard’s payments are stopped, and it’s forgotten');
select tests.ok(tests.sub('y_elsewhere') ->> 'cancel_at' is null, 'a yard this database never had is left alone');

-- The admin page.
select tests.login('00000000-0000-0000-0000-0000000000b3');
create temp table o as select public.admin_overview() as j;
select tests.ok((public.check_plans() ->> 'changed')::int = 0, 'an admin can check every yard');
select tests.logout();
select tests.ok((select j ->> 'payments' from o) = 'live', 'the admin page says payments are open');
select tests.ok((select y -> 'plan' ->> 'state' = 'late' from o, jsonb_array_elements(j -> 'yards') y where y ->> 'id' = 'y_cedar')
  and (select y ->> 'freeUntil' = '2027-08-10' from o, jsonb_array_elements(j -> 'yards') y where y ->> 'id' = 'y_ash'), 'and how each yard’s are going');

-- Trying it out with Stripe's test key: only admins can, and none of it counts afterwards.
select tests.key('sk_' || 'test_tests');
delete from stripe.things where kind = 'subscriptions';
update public.yard_plans set subscription_id = null, state = null, next_on = null, since = null, first_paid = null where yard_id = 'y_cedar';
update public.yards set settings = settings || '{"subscription":{"referredBy":"y_ash"}}' where id = 'y_cedar';
update public.yards set settings = settings || '{"subscription":{"referrals":[{"yardId":"y_cedar","waiting":true}]}}' where id = 'y_ash';
select tests.ok(tests.plan('y_ash') @> '{"on": false, "state": "paying"}', 'with a test key, a yard that pays is left as it was');
select tests.ok(tests.pay('y_ash') ? 'problem', 'and other yards can’t pay with pretend cards');
select tests.ok(tests.pay_and_finish('y_cedar') ->> 'state' = 'paying', 'an admin can try it');
select tests.ok(not tests.yard('y_ash') -> 'subscription' ? 'freeUntil', 'which earns nobody free months');
select tests.key('sk_' || 'live_tests');
select tests.ok(tests.plan('y_cedar') = '{"on": true}', 'and is forgotten when the live key goes in');

rollback;
