-- Checks what yards pay Hoof & Home (20270101000000_yard_plans.sql and 20270201000000_prices_by_size.sql): that a yard is asked
-- for the right money, once, and that it stops when it should.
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

-- What a yard owner would do and see, whoever is asking. What it pays comes separately from how it's going.
create function tests.owner(p_yard text) returns uuid language sql security definer as $$
  select user_id from public.memberships where yard_id = p_yard and role = 'yard' $$;
create function tests.look(p_yard text, p_fresh boolean) returns jsonb language plpgsql as $$
declare
  a jsonb;
begin
  perform tests.login(tests.owner(p_yard));
  a := public.yard_plan(p_yard, p_fresh);
  perform tests.logout();
  return a;
end;
$$;
create function tests.plan(p_yard text, p_fresh boolean default true) returns jsonb language sql as $$
  select tests.look(p_yard, p_fresh) - '{price,was,kept,keepBy}'::text[] $$;
create function tests.price(p_yard text) returns jsonb language sql as $$
  select tests.look(p_yard, true) - '{on,trying,state,next,since}'::text[] $$;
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
-- However many horses it had, it has this many now.
create function tests.horses(p_yard text, p_many integer) returns void language sql as $$
  delete from public.records where yard_id = p_yard and kind = 'horses';
  insert into public.records (yard_id, kind, id, data)
    select p_yard, 'horses', 'h_' || n, jsonb_build_object('name', 'Horse ' || n) from generate_series(1, p_many) n $$;
grant execute on all functions in schema tests to anon, authenticated;

-- Four yards, with staff and a horse owner at the first. The person who runs the third is one of Hoof & Home's admins, and
-- runs the fourth as well. They sign up once there's a price, so they pay.
select tests.day('2027-01-04');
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

-- Before the price starts. A yard that's here then is free for good (see further down), so this is only to be sure.
select tests.key('sk_' || 'live_tests' || chr(10)); -- copied with the end of the line
select tests.day('2027-01-01');
select tests.ok(public.hh_payments() = 'live' and tests.plan('y_ash') = '{"on": true}', 'with the key, payments are open');
select tests.ok(tests.pay('y_ash') ->> 'problem' = 'It’s free until 2 January, so there’s nothing to set up yet.', 'nobody can pay before 2 January');
select tests.ok(tests.asked('POST%') = 0, 'so Stripe still hasn’t been asked for money');

-- Who can see it and pay.
select tests.key('sk_' || 'live_tests');
select tests.day('2027-01-02');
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

-- Yards that signed up before the price started are free for good. Elm's owner signs up in time, and so does Fir's, who only
-- opens the email to confirm it on 2 January. Gorse's signs up that day, and Holly's was a horse owner before then.
insert into auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'elm@example.com', '2026-12-30 12:00+00', '2026-12-30 12:00+00', '{}'),
  ('00000000-0000-0000-0000-0000000000c2', 'fir@example.com', '2027-01-02 09:00+00', '2027-01-01 23:59+00', '{"pending": {"yardName": "Fir Farm"}}'),
  ('00000000-0000-0000-0000-0000000000c3', 'gorse@example.com', '2027-01-02 09:00+00', '2027-01-02 00:01+00', '{"pending": {"yardName": "Gorse Farm"}}'),
  ('00000000-0000-0000-0000-0000000000c4', 'holly@example.com', '2026-12-30 12:00+00', '2026-12-30 12:00+00', '{"pending": {"code": "ASHYARD"}}');
create function tests.free(p_yard text) returns boolean language sql as $$
  select tests.yard(p_yard) -> 'subscription' = '{"freeUntil": "9999-12-31"}' $$;
select tests.day('2027-01-01');
select tests.login('00000000-0000-0000-0000-0000000000c1');
select public.create_yard('y_elm', '{"name":"Elm Farm"}', '{"code":"ELMFARM","staffCode":"STAFF-205","referralCode":"HH-205"}', '[]');
select tests.logout();
select tests.ok(tests.free('y_elm'), 'a yard that signs up by the end of 1 January is free for good');
select tests.day('2027-01-02');
select tests.login('00000000-0000-0000-0000-0000000000c1');
select public.create_yard('y_elm2', '{"name":"Elm Two"}', '{"code":"ELMTWO","staffCode":"STAFF-206","referralCode":"HH-206"}', '[]');
select tests.login('00000000-0000-0000-0000-0000000000c2');
select public.create_yard('y_fir', '{"name":"Fir Farm"}', '{"code":"FIRFARM","staffCode":"STAFF-207","referralCode":"HH-207"}', '[]');
select public.create_yard('y_fir2', '{"name":"Fir Two"}', '{"code":"FIRTWO","staffCode":"STAFF-208","referralCode":"HH-208"}', '[]');
select tests.login('00000000-0000-0000-0000-0000000000c3');
select public.create_yard('y_gorse', '{"name":"Gorse","subscription":{"freeUntil":"9999-12-31"}}', '{"code":"GORSE1","staffCode":"STAFF-209","referralCode":"HH-209"}', '[]');
select tests.login('00000000-0000-0000-0000-0000000000c4');
select public.create_yard('y_holly', '{"name":"Holly Farm"}', '{"code":"HOLLY1","staffCode":"STAFF-210","referralCode":"HH-210"}', '[]');
select tests.logout();
select tests.ok(tests.free('y_fir'), 'so is one whose owner signed up in time, but confirmed their email later');
select tests.ok(not tests.yard('y_elm2') ? 'subscription' and not tests.yard('y_fir2') ? 'subscription', 'a second yard made after that isn’t');
select tests.ok(not tests.yard('y_gorse') ? 'subscription', 'nor is one that signs up on the day, whatever it says');
select tests.ok(not tests.yard('y_holly') ? 'subscription', 'nor is a new yard whose owner was only a horse owner before');

select tests.login('00000000-0000-0000-0000-0000000000c1');
update public.yards set settings = settings - 'subscription' where id = 'y_elm';
update public.yards set settings = settings || '{"subscription":{"freeUntil":"9999-12-31"}}' where id = 'y_elm2';
select tests.logout();
select tests.ok(tests.free('y_elm') and not tests.yard('y_elm2') ? 'subscription', 'a yard owner can’t change which it is');

select tests.day('2027-02-01');
delete from stripe.asked;
select tests.ok(tests.pay('y_elm') = '{"problem": "Your yard is free for good, so there’s nothing to pay."}' and tests.asked('%') = 0, 'a yard that’s free for good can’t be asked to pay');
select tests.ok(tests.pay('y_elm2') ->> 'url' like 'https://checkout.stripe.com/%', 'the others can');
select tests.login('00000000-0000-0000-0000-0000000000b3');
select tests.ok((select bool_and(case y ->> 'id' when 'y_elm' then y ->> 'freeUntil' = '9999-12-31' when 'y_elm2' then y ->> 'freeUntil' is null else true end)
  from jsonb_array_elements(public.admin_overview() -> 'yards') y), 'the admin page can tell which is which');

-- A code earns nothing if either yard never pays, so nothing is promised.
select tests.login('00000000-0000-0000-0000-0000000000c1');
select tests.ok(public.apply_referral('y_elm', 'HH-209') ->> 'done' = 'Thanks! We’ve told Gorse.', 'a yard that’s free for good can still say who told it');
select tests.login('00000000-0000-0000-0000-0000000000c4');
select tests.ok(public.apply_referral('y_holly', 'HH-207') ->> 'done' = 'Thanks! We’ve told Fir Farm.', 'and be told that another yard has used its code');
select tests.logout();
select tests.ok(tests.told('y_gorse', 'referral:y_elm') = 'Elm Farm used your code: Thank you for spreading the word!'
  and tests.told('y_fir', 'referral:y_holly') = 'Holly Farm used your code: Thank you for spreading the word!', 'with no free months promised to either');
select tests.ok(tests.yard('y_gorse') -> 'subscription' = '{"referrals": [{"yardId": "y_elm", "name": "Elm Farm", "date": "2027-02-01"}]}', 'or waited for');
select tests.pay_and_finish('y_holly');
select tests.ok(tests.told('y_fir', 'referral-paid:y_holly') is null and tests.yard('y_fir') -> 'subscription' ->> 'freeUntil' = '9999-12-31', 'when the other yard pays, it’s still free for good');

-- Running the file again, or for the first time, when there are yards here already.
update public.yards set settings = settings - 'subscription' where id in ('y_elm', 'y_ash');
update public.yards set settings = settings || '{"subscription":{"freeUntil":"2027-03-20","referrals":[{"yardId":"y_x","name":"X"}]}}' where id = 'y_fir';
update public.yards set created_at = '2027-01-04 12:00+00';
update public.yards set created_at = '2027-01-01 23:59+00' where id = 'y_elm';
update public.yards set created_at = '2027-01-02 00:00+00' where id = 'y_elm2';
update public.yards set created_at = '2027-01-02 09:05+00' where id = 'y_fir'; -- just after confirming their email
drop function public.hh_sizes(); -- which is how it knows that the file after it has been run, and it won't undo that
\ir ../migrations/20270101000000_yard_plans.sql
\ir ../migrations/20270201000000_prices_by_size.sql
\ir ../../tests/support/clock.sql
select tests.ok(tests.free('y_elm'), 'a yard that was here by the end of 1 January becomes free for good');
select tests.ok(tests.yard('y_fir') -> 'subscription' = '{"freeUntil": "9999-12-31", "referrals": [{"yardId": "y_x", "name": "X"}]}', 'so does one whose owner confirmed their email later, in place of any free months, and keeping the yards it told');
select tests.ok((select count(*) from public.yards where settings -> 'subscription' ->> 'freeUntil' = '9999-12-31') = 2, 'and no others do, even one from the first minute of the day');

-- What a yard pays from 1 February: by how many horses it has, unless its card was in before then. Juniper, Kestrel, Larch and
-- Maple sign up in January, and Nettle and Oak in February.
insert into auth.users (id, email, email_confirmed_at)
  select ('00000000-0000-0000-0000-0000000000d' || n)::uuid, 'd' || n || '@example.com', now() from generate_series(1, 6) n;
create function tests.sign_up(p_day text, p_who integer, p_yard text, p_name text) returns void language plpgsql as $$
begin
  perform tests.day(p_day);
  perform tests.login(('00000000-0000-0000-0000-0000000000d' || p_who)::uuid);
  perform public.create_yard(p_yard, jsonb_build_object('name', p_name),
    jsonb_build_object('code', upper(replace(p_yard, '_', '')) || '1', 'staffCode', 'STAFF-30' || p_who, 'referralCode', 'HH-30' || p_who), '[]');
  perform tests.logout();
end;
$$;
-- What Stripe will take at its next payment, and what for.
create function tests.next_payment(p_yard text) returns text language sql as $$
  select (stripe.item(p_yard) -> 'price' ->> 'unit_amount')::integer / 100 || ' on ' || public.hh_plan_next(stripe.sub(p_yard)) $$;
create function tests.page() returns jsonb language sql as $$
  select fields from stripe.asked where what = 'POST checkout/sessions' order by n desc limit 1 $$;

select tests.sign_up('2027-01-10', 1, 'y_juniper', 'Juniper Farm');
select tests.sign_up('2027-01-10', 2, 'y_kestrel', 'Kestrel Farm');
select tests.sign_up('2027-01-10', 3, 'y_larch', 'Larch Farm');
select tests.sign_up('2027-01-31', 4, 'y_maple', 'Maple Farm');
select tests.horses(yard, many) from (values ('y_juniper', 45), ('y_kestrel', 45), ('y_larch', 30), ('y_maple', 41)) v (yard, many);
select tests.day('2027-01-31');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "keepBy": "2027-01-31"}', 'in January it’s £10 for any yard, and they’re told when to have their card in by to keep it');
select tests.pay_and_finish('y_juniper');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "kept": true}' and tests.next_payment('y_juniper') = '10 on 2027-02-28', 'one that has it in on the last day keeps it');
select tests.ok(tests.page() ->> 'custom_text[submit][message]' = 'One price for the whole of Juniper Farm, however many horses, for as long as you’re with us. You can stop at any time, in Yard settings.', 'which Stripe’s page says too');
select tests.pay('y_kestrel');

select tests.day('2027-02-01');
select stripe.finish((select session_id from public.yard_plans where yard_id = 'y_kestrel'));
select tests.ok(tests.price('y_kestrel') = '{"price": 10, "kept": true}', 'so does one that opened the page in time, and finished it after midnight');
select tests.ok(tests.price('y_larch') = '{"price": 25}', 'one that didn’t pays by how many horses it has');
select tests.pay_and_finish('y_larch');
select tests.ok(tests.price('y_larch') = '{"price": 25}' and tests.next_payment('y_larch') = '25 on 2027-03-01'
  and stripe.sub('y_larch') -> 'latest_invoice' ->> 'amount_paid' = '2500', 'and that’s what it’s charged');
select tests.ok(tests.page() ->> 'custom_text[submit][message]' = 'It goes by how many horses you have in the app. Each month it’s £10 for up to 20, £25 for 21 to 40, £45 for more than 40. We’ll tell you at least a week before yours goes up. You can stop at any time, in Yard settings.'
  and not tests.page() ? 'subscription_data[metadata][keeps]', 'which the page explains');
select tests.pay_and_finish('y_maple');
select tests.ok(tests.price('y_maple') = '{"price": 45}' and tests.next_payment('y_maple') = '45 on 2027-03-01', 'as is one with more than 40');
select tests.ok((select jsonb_agg(data ->> 'product_data[name]' order by data ->> 'unit_amount') from stripe.things where kind = 'prices')
  = '["Hoof & Home", "Hoof & Home (21 to 40 horses)", "Hoof & Home (more than 40 horses)"]', 'each price is made once, with a name that says who it’s for');
select tests.ok(tests.price('y_elm') = '{}', 'a yard that’s free for good has no price');

select tests.sign_up('2027-02-01', 5, 'y_nettle', 'Nettle Farm');
create temp table sizes as select many, null::jsonb as price from unnest('{0,20,21,40,41}'::integer[]) many;
do $$
declare
  n integer;
begin
  foreach n in array '{0,20,21,40,41}'::integer[] loop
    perform tests.horses('y_nettle', n);
    update sizes set price = tests.price('y_nettle') where many = n;
  end loop;
end;
$$;
select tests.ok((select jsonb_agg(price order by many) from sizes) = '[{"price": 10}, {"price": 10}, {"price": 25}, {"price": 25}, {"price": 45}]',
  'a new yard’s price is right at each size, and it can’t keep January’s');

-- Growing, and getting smaller again, once it's paying.
select tests.horses('y_nettle', 20);
select tests.pay_and_finish('y_nettle');
select tests.ok(tests.price('y_nettle') = '{"price": 10}' and tests.next_payment('y_nettle') = '10 on 2027-03-01', 'with 20 horses it’s £10');
select tests.horses('y_nettle', 21);
select tests.day('2027-02-22');
select tests.ok(tests.price('y_nettle') = '{"price": 25, "was": [{"price": 10, "until": "2027-03-01"}]}' and tests.next_payment('y_nettle') = '25 on 2027-03-01',
  'one more, and it’s £25 from the next payment, if that’s a week away');
select tests.ok(stripe.sub('y_nettle') -> 'latest_invoice' ->> 'amount_paid' = '1000', 'with nothing to pay until then');
select tests.ok(tests.told('y_nettle', 'price-change:2027-03-01:2500') = 'Your price goes up to £25 a month: From 1 March, as you have 21 horses in the app and £10 a month is for up to 20. If any of them have left, take them off before then.', 'and they’re told');
delete from stripe.asked;
select tests.price('y_nettle');
select tests.ok(tests.asked('POST%') = 0 and (select count(*) from public.records where yard_id = 'y_nettle' and kind = 'notifications') = 1, 'once');
select tests.horses('y_nettle', 1);
select tests.day('2027-02-28');
select tests.ok(tests.price('y_nettle') = '{"price": 10}' and tests.next_payment('y_nettle') = '10 on 2027-03-01', 'if they take some off before then, it stays as it was');
select tests.ok(tests.told('y_nettle', 'price-change:2027-03-01:1000') = 'Your price is staying at £10 a month: It isn’t changing on 1 March after all, as you have 1 horse in the app.', 'and they’re told that too');
select tests.horses('y_nettle', 41);
select tests.ok(tests.price('y_nettle') = '{"price": 10}' and tests.next_payment('y_nettle') = '10 on 2027-03-01', 'if the next payment is less than a week away, that one stays the same');
select tests.day('2027-03-01');
select stripe.payment_works('y_nettle');
select tests.ok(tests.price('y_nettle') = '{"price": 45, "was": [{"price": 10, "until": "2027-04-01"}]}' and tests.next_payment('y_nettle') = '45 on 2027-04-01', 'and it changes from the one after');
select tests.day('2027-04-01');
select stripe.payment_works('y_nettle');
select tests.ok(stripe.sub('y_nettle') -> 'latest_invoice' ->> 'amount_paid' = '4500', 'when that’s what is taken');
select tests.horses('y_nettle', 40);
select tests.day('2027-04-30');
select tests.ok(tests.price('y_nettle') = '{"price": 25, "was": [{"price": 10, "until": "2027-04-01"}, {"price": 45, "until": "2027-05-01"}]}'
  and tests.next_payment('y_nettle') = '25 on 2027-05-01', 'a lower price is from the very next payment, even tomorrow’s');
select tests.ok(tests.told('y_nettle', 'price-change:2027-05-01:2500') = 'Your price goes down to £25 a month: From 1 May, as you have 40 horses in the app.', 'which they’re told');

-- What doesn't change a price.
select tests.horses('y_juniper', 60);
select tests.day('2027-02-28');
select stripe.payment_works('y_juniper');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "kept": true}' and tests.next_payment('y_juniper') = '10 on 2027-03-28', 'a yard that keeps its price can have as many horses as it likes');
select stripe.it_ends('y_juniper');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "kept": true}', 'and even if it stops');
select tests.day('2027-06-01');
select tests.pay_and_finish('y_juniper');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "kept": true}' and tests.next_payment('y_juniper') = '10 on 2027-07-01', 'it’s there when it comes back');

select tests.day('2027-03-01');
select stripe.payment_fails('y_larch');
select tests.horses('y_larch', 50);
select tests.ok(tests.plan('y_larch') ->> 'state' = 'late' and tests.next_payment('y_larch') = '25 on 2027-03-01', 'a payment that didn’t go through isn’t made any bigger');
select stripe.payment_works('y_larch');
select tests.ok(tests.next_payment('y_larch') = '25 on 2027-04-01' and tests.price('y_larch') ->> 'price' = '45' and tests.next_payment('y_larch') = '45 on 2027-04-01', 'the one after it is');
select stripe.they_stop('y_larch');
select tests.horses('y_larch', 1);
select tests.ok(tests.plan('y_larch') ->> 'state' = 'ending' and tests.next_payment('y_larch') = '45 on 2027-04-01', 'nor is there one to change when they’ve stopped');

-- With free months still to come.
select tests.sign_up('2027-02-02', 6, 'y_oak', 'Oak Farm');
update public.yards set settings = settings || '{"subscription":{"freeUntil":"2027-06-01"}}' where id = 'y_oak';
select tests.pay_and_finish('y_oak');
select tests.horses('y_oak', 21);
select tests.ok(tests.price('y_oak') = '{"price": 25, "was": [{"price": 10, "until": "2027-06-01"}]}' and tests.next_payment('y_oak') = '25 on 2027-06-01'
  and stripe.sub('y_oak') ->> 'status' = 'trialing', 'a change of price leaves free months as they were');
update public.yards set settings = jsonb_set(settings, '{subscription,freeUntil}', '"2027-09-01"') where id = 'y_oak';
select tests.horses('y_oak', 41);
select tests.ok(tests.price('y_oak') ->> 'price' = '45' and tests.next_payment('y_oak') = '45 on 2027-09-01', 'and one can change with more of them');

-- What somebody does in Stripe itself.
select stripe.happens('y_oak', jsonb_build_object('items', jsonb_build_object('data', jsonb_build_array(stripe.item('y_oak') || '{"price": {"unit_amount": 1500, "lookup_key": null}}'))));
select tests.ok(tests.price('y_oak') ->> 'price' = '15' and tests.next_payment('y_oak') = '15 on 2027-09-01', 'a price that a yard has been given in Stripe is left alone');
select tests.ok(tests.told('y_oak', 'price-change:2027-09-01:1500') = 'Your price goes up to £15 a month: From 1 September.', 'and they’re told of it');
select stripe.happens('y_maple', jsonb_build_object('metadata', stripe.sub('y_maple') -> 'metadata' || '{"keeps": "yes"}'));
select tests.ok(tests.price('y_maple') @> '{"price": 10, "kept": true}' and tests.next_payment('y_maple') = '10 on 2027-03-01', 'one can be let keep £10 for good there too');

-- If payments don't open until February, yards from before then have two weeks more.
delete from public.yard_payments_open;
update public.yard_plans set kept = null, price = null, was = null, subscription_id = null, session_id = null, state = null where yard_id in ('y_juniper', 'y_kestrel', 'y_nettle');
delete from stripe.things where kind = 'subscriptions' and data -> 'metadata' ->> 'yard_id' in ('y_juniper', 'y_kestrel', 'y_nettle');
select tests.key('');
select tests.day('2027-02-10');
select tests.ok(tests.price('y_juniper') ->> 'price' = '10' and tests.price('y_nettle') = '{"price": 25}', 'until they open, a yard from January isn’t told that it has missed out');
select tests.key('sk_' || 'live_tests');
select tests.day('2027-02-12');
select public.check_plans();
select tests.day('2027-02-26');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "keepBy": "2027-02-26"}' and tests.price('y_nettle') = '{"price": 25}', 'once they do, it has two weeks, and a newer one doesn’t');
select tests.pay_and_finish('y_juniper');
select tests.ok(tests.price('y_juniper') = '{"price": 10, "kept": true}', 'so it can still keep its price');
select tests.day('2027-02-27');
select tests.ok(tests.price('y_kestrel') = '{"price": 45}', 'but not after that');

-- Trying it out with Stripe's test key: only admins can, and none of it counts afterwards.
select tests.key('sk_' || 'test_tests');
delete from stripe.things where kind = 'subscriptions';
update public.yard_plans set subscription_id = null, state = null, next_on = null, since = null, first_paid = null where yard_id = 'y_cedar';
update public.yards set settings = settings || '{"subscription":{"referredBy":"y_ash"}}' where id = 'y_cedar';
update public.yards set settings = settings || '{"subscription":{"referrals":[{"yardId":"y_cedar","waiting":true}]}}' where id = 'y_ash';
select tests.ok(tests.plan('y_ash') @> '{"on": false, "state": "paying"}', 'with a test key, a yard that pays is left as it was');
select tests.ok(tests.pay('y_ash') ? 'problem', 'and other yards can’t pay with pretend cards');
select tests.day('2027-01-20');
select tests.ok(tests.pay_and_finish('y_cedar') ->> 'state' = 'paying' and tests.price('y_cedar') = '{"price": 10, "kept": true}', 'an admin can try it');
select tests.day('2027-02-27');
select tests.ok(not tests.yard('y_ash') -> 'subscription' ? 'freeUntil', 'which earns nobody free months');
select tests.key('sk_' || 'live_tests');
select tests.ok(tests.plan('y_cedar') = '{"on": true}' and tests.price('y_cedar') = '{"price": 10}', 'and is forgotten when the live key goes in');

-- An admin's own yard is free for good too, but they can still try paying with a pretend card, even before there's a price.
select tests.day('2026-12-31');
select tests.login('00000000-0000-0000-0000-0000000000b3');
select public.create_yard('y_ivy', '{"name":"Ivy Lodge"}', '{"code":"IVYLODGE","staffCode":"STAFF-211","referralCode":"HH-211"}', '[]');
select tests.logout();
select tests.ok(tests.pay('y_ivy') ->> 'problem' like 'Your yard is free for good%', 'an admin’s yard that’s free for good has nothing to pay either');
select tests.key('sk_' || 'test_tests');
select tests.ok(tests.plan('y_ivy') = '{"on": true, "trying": true}', 'until they try it with a test key');
select tests.ok(tests.pay_and_finish('y_ivy') = '{"on": true, "trying": true, "state": "paying", "next": "2027-01-31", "since": "2026-12-31"}', 'when it pays from the same day, like any other');
select tests.key('sk_' || 'live_tests');
select tests.ok(tests.plan('y_ivy') = '{"on": true}' and tests.free('y_ivy'), 'and it’s free for good again with the live key');

rollback;
