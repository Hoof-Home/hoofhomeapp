-- What each yard pays Hoof & Home: £10 a month if it signs up from 2 January 2027, one price for the whole yard. Yards that
-- signed up before then stay free for good.
--
-- Stripe takes the money. This file lets a yard owner set the payment up, change their card or stop (Yard settings ›
-- Subscription), finds out from Stripe how each yard's payments are going, and shows that on the admin page (/admin).
--
-- Running it charges nobody. A yard only pays once its owner has put their own card in on Stripe's page, and nobody can do
-- that before 2 January 2027, or before Stripe is connected:
--
--   1. In Stripe, find your live secret key (Developers › API keys). It starts with sk_live_.
--   2. In Supabase, open the Vault and add it as a new secret, with the name stripe_secret_key.
--   3. Open the admin page in the app, which says how things stand.
--
-- Keep that key to yourself: it doesn't belong in this file, the app, an email or a chat. Deleting the secret stops anyone
-- new from paying. Yards that pay already carry on, as it's Stripe that takes each payment, until they're stopped there.
--
-- Run this after the earlier files in this folder. Running it twice does no harm. Run it before 2 January 2027 if you can, so
-- that it's there for whoever signs up in the last few hours. From 1 February 2027 new yards pay by how many horses they have,
-- which is in the file after this one: 20270201000000_prices_by_size.sql.

do $$
begin
  if to_regprocedure('public.am_i_admin()') is null then
    raise exception 'Run the earlier files in this folder first, in date order: this one needs 20261220000000_admin.sql.';
  elsif to_regprocedure('public.hh_sizes()') is not null then
    -- That file has newer versions of some of what's here, which this would undo.
    raise exception 'There’s nothing to do: you’ve run 20270201000000_prices_by_size.sql, which comes after this one.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- The price. The app shows people the same numbers from src/data/plan.ts, so change them there too.
-- Yards that are paying already stay on the price they signed up at.
-- ---------------------------------------------------------------------------------------------------------------

-- What a yard pays each month, in pence.
create or replace function public.hh_price() returns integer
language sql immutable set search_path = '' as $$ select 1000 $$;

-- The first day anyone pays. Yards that sign up before then never do.
create or replace function public.hh_price_from() returns date
language sql immutable set search_path = '' as $$ select date '2027-01-02' $$;

-- Free months a yard gets for each other yard that uses its code, once that yard has made its first payment.
create or replace function public.hh_free_months() returns integer
language sql immutable set search_path = '' as $$ select 3 $$;

-- When the free months end for a yard that's free for good: the last day there is.
create or replace function public.hh_for_good() returns date
language sql immutable set search_path = '' as $$ select date '9999-12-31' $$;

-- The day it is in the UK.
create or replace function public.hh_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/London')::date $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Yards that signed up before the price began: free for good
-- ---------------------------------------------------------------------------------------------------------------

-- Whether this moment was in time, going by the clock in the UK.
create or replace function public.hh_in_time(p_when timestamptz) returns boolean
language sql stable set search_path = ''
as $$ select (p_when at time zone 'Europe/London')::date < public.hh_price_from() $$;

-- Whether a yard is one of those.
create or replace function public.hh_free_for_good(p_yard text) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.yards
    where id = p_yard and (settings -> 'subscription' ->> 'freeUntil')::date = public.hh_for_good());
$$;

-- A new yard, if it's in time. So is one whose owner signed up in time but only opened the email to confirm it afterwards:
-- until their yard is made, its name waits with their sign-up.
create or replace function public.yards_before_insert() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.hh_today() < public.hh_price_from() or (
    exists (select 1 from auth.users
      where id = auth.uid() and raw_user_meta_data -> 'pending' ? 'yardName' and public.hh_in_time(created_at))
    and not exists (select 1 from public.memberships where user_id = auth.uid() and role = 'yard')
  ) then
    new.settings := jsonb_set(new.settings, '{subscription}',
      coalesce(new.settings -> 'subscription', '{}'::jsonb) || jsonb_build_object('freeUntil', public.hh_for_good()));
  end if;
  return new;
end;
$$;

drop trigger if exists yards_before_insert on public.yards;
create trigger yards_before_insert
  before insert on public.yards
  for each row execute function public.yards_before_insert();

-- Those that are here already. In case this is first run after the price began, that takes in anyone's first yard if they
-- signed up in time and only confirmed their email afterwards.
update public.yards y
  set settings = jsonb_set(y.settings, '{subscription}',
    coalesce(y.settings -> 'subscription', '{}'::jsonb) || jsonb_build_object('freeUntil', public.hh_for_good()))
  where not public.hh_free_for_good(y.id) and (public.hh_in_time(y.created_at) or exists (
    select 1 from public.memberships m join auth.users u on u.id = m.user_id
      where m.yard_id = y.id and m.role = 'yard'
        and public.hh_in_time(u.created_at) and not public.hh_in_time(u.email_confirmed_at)
        and not exists (select 1 from public.memberships n join public.yards o on o.id = n.yard_id
          where n.user_id = u.id and n.role = 'yard' and o.created_at < y.created_at)));

-- ---------------------------------------------------------------------------------------------------------------
-- What's kept
-- ---------------------------------------------------------------------------------------------------------------

-- Which of Stripe's customers each yard is, and how its payments were going when Stripe was last asked. The app can't read
-- this. It isn't tied to the yards table, on purpose: once a yard has been deleted, this is what says that its payments
-- still have to be stopped.
create table if not exists public.yard_plans (
  yard_id text primary key,
  live boolean, -- whether these are real, or Stripe's test ones
  customer_id text,
  subscription_id text,
  session_id text, -- a payment page that has been opened, and may or may not have been finished
  state text, -- paying, late, ending or ended: see YardPlan in src/data/types.ts
  next_on date, -- the next payment, or when they end
  since date, -- when its payments began, after any free months. Nothing while a promotion code makes them free
  first_paid date, -- its first payment, which is when the yard that told it about us gets its free months
  checked_at timestamptz
);
alter table public.yard_plans enable row level security;
revoke all on public.yard_plans from public, anon, authenticated;

-- The part of it the app shows, kept with the yard's codes because only the yard owner can read those.
alter table public.yard_codes add column if not exists plan jsonb;

-- ---------------------------------------------------------------------------------------------------------------
-- Asking Stripe
-- ---------------------------------------------------------------------------------------------------------------

-- Lets the database ask other services things. It comes with Supabase, and only has to be switched on.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'http')
     and not exists (select 1 from pg_extension where extname = 'http') then
    create extension http with schema extensions;
  end if;
end;
$$;

-- Stripe writes moments as seconds since 1970. This is the day one falls on in the UK.
create or replace function public.hh_day(p_seconds text) returns date
language sql immutable set search_path = ''
as $$ select (to_timestamp(p_seconds::double precision) at time zone 'Europe/London')::date $$;

-- And the other way round. Midday, so that it's the same day whether or not the clocks have changed.
create or replace function public.hh_seconds(p_day date) returns bigint
language sql immutable set search_path = ''
as $$ select extract(epoch from (p_day + time '12:00') at time zone 'Europe/London')::bigint $$;

-- Text as it's sent to Stripe: every letter by its number (H is %48), so nothing in a yard's name can be mistaken for
-- part of what's being asked.
create or replace function public.hh_escape(p text) returns text
language sql immutable set search_path = ''
as $$ select regexp_replace(encode(convert_to(p, 'UTF8'), 'hex'), '(..)', '%\1', 'g') $$;

-- Hoof & Home's own secret key for Stripe, from Supabase's Vault.
create or replace function public.hh_stripe_key() returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  k text;
begin
  if to_regclass('vault.decrypted_secrets') is null then
    return null;
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into k using 'stripe_secret_key';
  return nullif(regexp_replace(k, '\s', '', 'g'), '');
end;
$$;

-- Whether yards can pay: 'live', 'test' (a key for trying it out with, so only Hoof & Home's admins can), 'wrong' (that isn't
-- a secret key) or 'off' (there isn't one yet).
create or replace function public.hh_payments() returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  k text := public.hh_stripe_key();
begin
  if k is null or not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname = 'http' and n.nspname in ('public', 'extensions')
  ) then
    return 'off';
  end if;
  return case when k ~ '^[rs]k_live_' then 'live' when k ~ '^[rs]k_test_' then 'test' else 'wrong' end;
end;
$$;

-- Whether this yard can set its payment up.
create or replace function public.hh_plan_open(p_yard text) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case public.hh_payments()
    when 'live' then true
    when 'test' then exists (
      select 1 from public.memberships m join public.app_admins a on a.user_id = m.user_id
      where m.yard_id = p_yard and m.role = 'yard')
    else false
  end;
$$;

-- Whether this yard is an admin's, for trying it out with Stripe's test key. It pays then, with a pretend card, even if it's
-- really free for good or the price hasn't begun, so that all of this can be tried before anyone pays for real.
create or replace function public.hh_trying(p_yard text) returns boolean
language sql
stable
security definer
set search_path = public
as $$ select public.hh_payments() = 'test' and public.hh_plan_open(p_yard) $$;

-- Asks Stripe something, and gives back its answer. If Stripe doesn't know the thing it was asked about, the answer has an
-- 'error' in it. Anything else that goes wrong is raised.
create or replace function public.hh_stripe(p_method text, p_path text, p_fields jsonb default '{}'::jsonb) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_fields text;
  v_status integer;
  v_said text;
  a jsonb;
begin
  select string_agg(public.hh_escape(f.key) || '=' || public.hh_escape(f.value), '&')
    into v_fields from jsonb_each_text(p_fields) f;
  begin
    perform http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
  exception when others then
    null; -- it has a limit of its own
  end;
  select r.status, r.content into v_status, v_said
    from http((
      p_method,
      'https://api.stripe.com/v1/' || p_path || case when p_method <> 'POST' then coalesce('?' || v_fields, '') else '' end,
      array[
        http_header('Authorization', 'Bearer ' || public.hh_stripe_key()),
        http_header('Stripe-Version', '2025-09-30.clover')
      ],
      case when p_method = 'POST' then 'application/x-www-form-urlencoded' end,
      case when p_method = 'POST' then coalesce(v_fields, '') end
    )::http_request) r;
  begin
    a := v_said::jsonb;
  exception when others then
    a := null; -- not from Stripe itself, but from something on the way
  end;
  if a is not null and (v_status between 200 and 299 or a -> 'error' ->> 'code' = 'resource_missing') then
    return a;
  end if;
  raise exception 'Stripe: %', coalesce(a -> 'error' ->> 'message', 'no answer (' || v_status || ')');
end;
$$;

-- The price as Stripe knows it, which is made the first time it's needed.
create or replace function public.hh_stripe_price() returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := 'hoof_and_home_' || public.hh_price();
  a jsonb := public.hh_stripe('GET', 'prices',
    jsonb_build_object('lookup_keys[0]', v_name, 'active', 'true', 'limit', '1'));
begin
  if a -> 'data' -> 0 ->> 'id' is null then
    a := jsonb_build_object('data', jsonb_build_array(public.hh_stripe('POST', 'prices', jsonb_build_object(
      'lookup_key', v_name,
      'transfer_lookup_key', 'true',
      'currency', 'gbp',
      'unit_amount', public.hh_price(),
      'recurring[interval]', 'month',
      'tax_behavior', 'inclusive',
      'product_data[name]', 'Hoof & Home',
      'product_data[statement_descriptor]', 'HOOF AND HOME'))));
  end if;
  return a -> 'data' -> 0 ->> 'id';
end;
$$;

-- What a yard owner can do on Stripe's "manage payment" page: change their card and details, see their receipts, and stop
-- at the end of the month they've paid for. Made the first time it's needed.
create or replace function public.hh_stripe_portal() returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text;
begin
  select c ->> 'id' into v_id
    from jsonb_array_elements(
      public.hh_stripe('GET', 'billing_portal/configurations', '{"active": "true", "limit": "100"}') -> 'data') c
    where c -> 'metadata' ->> 'made_by' = 'hoof_and_home' limit 1;
  if v_id is null then
    v_id := public.hh_stripe('POST', 'billing_portal/configurations', jsonb_build_object(
      'metadata[made_by]', 'hoof_and_home',
      'business_profile[headline]', 'What your yard pays Hoof & Home',
      'features[payment_method_update][enabled]', 'true',
      'features[invoice_history][enabled]', 'true',
      'features[customer_update][enabled]', 'true',
      'features[customer_update][allowed_updates][0]', 'email',
      'features[customer_update][allowed_updates][1]', 'name',
      'features[customer_update][allowed_updates][2]', 'address',
      'features[subscription_cancel][enabled]', 'true',
      'features[subscription_cancel][mode]', 'at_period_end')) ->> 'id';
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- How a yard's payments are going
-- ---------------------------------------------------------------------------------------------------------------

-- How a subscription is going, in the app's words.
create or replace function public.hh_plan_state(p_sub jsonb) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_sub ->> 'status' in ('canceled', 'incomplete_expired') then 'ended'
    when p_sub ->> 'status' not in ('active', 'trialing') then 'late'
    when p_sub ->> 'cancel_at' is not null or p_sub ->> 'cancel_at_period_end' = 'true' then 'ending'
    else 'paying'
  end;
$$;

-- The day of its next payment, or when it ends or ended.
create or replace function public.hh_plan_next(p_sub jsonb) returns date
language sql immutable set search_path = ''
as $$
  select public.hh_day(coalesce(p_sub ->> 'ended_at', p_sub ->> 'cancel_at',
    p_sub -> 'items' -> 'data' -> 0 ->> 'current_period_end', p_sub ->> 'current_period_end'));
$$;

-- The day it began to pay, after any free months. Nothing while a promotion code makes them free. p_was is what this was when
-- Stripe was last asked, as Stripe doesn't say when a code ran out.
create or replace function public.hh_plan_since(p_sub jsonb, p_was date) returns date
language sql stable set search_path = ''
as $$
  select case
    when p_sub ->> 'status' = 'active' and p_sub -> 'latest_invoice' ->> 'status' = 'paid'
      and p_sub -> 'latest_invoice' ->> 'amount_paid' = '0' then null
    else greatest(
      public.hh_day(p_sub ->> 'start_date'),
      public.hh_day(p_sub ->> 'trial_end'),
      coalesce(case when p_was <= public.hh_today() then p_was end,
        public.hh_day(coalesce(p_sub -> 'items' -> 'data' -> 0 ->> 'current_period_start', p_sub ->> 'current_period_start'))))
  end;
$$;

-- Puts how a yard stands where the app reads it. Says whether that changed anything.
create or replace function public.hh_plan_tell(p_yard text) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  select jsonb_strip_nulls(jsonb_build_object(
      'on', public.hh_plan_open(p_yard), 'trying', case when public.hh_trying(p_yard) then true end,
      'state', p.state, 'next', p.next_on, 'since', p.since))
    into v from (select p_yard as id) y
      left join public.yard_plans p on p.yard_id = y.id and (p.live or public.hh_payments() <> 'live');
  update public.yard_codes set plan = v where yard_id = p_yard and plan is distinct from v;
  return found;
end;
$$;

-- Makes Stripe match what has happened at the yard since, and gives back the subscription as it is then. Nothing is ever cut
-- short: payments that are to stop do so at the end of the month that's been paid for.
create or replace function public.hh_plan_settle(p_yard text, p_sub jsonb) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_state text := public.hh_plan_state(p_sub);
  v_stopping boolean := p_sub ->> 'cancel_at' is not null or coalesce(p_sub ->> 'cancel_at_period_end', '') = 'true';
  v_closing boolean;
  v_free date;
  v_change jsonb;
  v_again boolean; -- whether to go on trying to take a payment that has failed
  a jsonb;
begin
  select settings -> 'closing' ->> 'deleteOn' is not null, (settings -> 'subscription' ->> 'freeUntil')::date
    into v_closing, v_free from public.yards where id = p_yard;
  if not found then
    v_closing := true; -- the yard has been deleted
  elsif public.hh_trying(p_yard) then
    v_free := null;
  elsif v_free > public.hh_today() + 729 then
    v_free := public.hh_today() + 729; -- Stripe can't plan more than two years ahead
  end if;
  if v_state = 'ended' then
    return p_sub;
  end if;
  if v_closing and not v_stopping then
    -- They're removing the yard, so it isn't charged again.
    v_change := '{"cancel_at_period_end": "true", "metadata[closing]": "yes"}';
    v_again := false;
  elsif not v_closing and v_stopping and p_sub -> 'metadata' ->> 'closing' = 'yes' then
    -- They were, and have changed their mind.
    v_change := '{"cancel_at_period_end": "false", "metadata[closing]": ""}';
    v_again := true;
  elsif v_state = 'paying' and v_free > public.hh_plan_next(p_sub) then
    -- Free months it has earned come after what it has paid for.
    v_change := jsonb_build_object('trial_end', public.hh_seconds(v_free), 'proration_behavior', 'none');
  else
    return p_sub;
  end if;
  if v_state = 'late' and p_sub -> 'latest_invoice' ->> 'status' = 'open' and v_again is not null then
    perform public.hh_stripe('POST', 'invoices/' || (p_sub -> 'latest_invoice' ->> 'id'),
      jsonb_build_object('auto_advance', v_again));
  end if;
  a := public.hh_stripe('POST', 'subscriptions/' || (p_sub ->> 'id'), v_change || '{"expand[0]": "latest_invoice"}');
  return case when a ? 'error' then p_sub else a end;
end;
$$;

-- Notes down what Stripe says about a yard's subscription.
create or replace function public.hh_plan_save(p_yard text, p_sub jsonb) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s jsonb := public.hh_plan_settle(p_yard, p_sub);
begin
  update public.yard_plans set
    live = (s ->> 'livemode')::boolean,
    customer_id = s ->> 'customer',
    subscription_id = s ->> 'id',
    state = public.hh_plan_state(s),
    next_on = public.hh_plan_next(s),
    since = public.hh_plan_since(s, since),
    checked_at = now()
  where yard_id = p_yard;

  -- Its first real payment. One of nothing doesn't count, such as at the start of some free months.
  if p_sub ->> 'livemode' = 'true' and p_sub -> 'latest_invoice' ->> 'status' = 'paid'
     and (p_sub -> 'latest_invoice' ->> 'amount_paid')::bigint > 0 then
    update public.yard_plans set first_paid = public.hh_today() where yard_id = p_yard and first_paid is null;
    if found then
      perform public.hh_thank_referrer(p_yard);
    end if;
  end if;
end;
$$;

-- Asks Stripe about one yard. Its row in yard_plans has to be there, and locked by whoever calls this.
create or replace function public.hh_plan_check(p_yard text) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.yard_plans;
  v_payments text := public.hh_payments();
  a jsonb;
begin
  if not public.hh_plan_open(p_yard) then
    return;
  end if;
  select * into p from public.yard_plans where yard_id = p_yard;

  -- What an admin did when trying it out with Stripe's test key means nothing to the live one.
  if p.live is distinct from (v_payments = 'live') then
    update public.yard_plans set live = (v_payments = 'live'), customer_id = null, subscription_id = null, session_id = null,
        state = null, next_on = null, since = null, first_paid = null
      where yard_id = p_yard returning * into p;
  end if;

  if p.session_id is not null then
    a := public.hh_stripe('GET', 'checkout/sessions/' || p.session_id);
    if a ->> 'status' = 'complete' then
      update public.yard_plans
        set session_id = null, customer_id = a ->> 'customer', subscription_id = a ->> 'subscription'
        where yard_id = p_yard returning * into p;
    elsif a ? 'error' or a ->> 'status' = 'expired' then
      update public.yard_plans set session_id = null where yard_id = p_yard returning * into p;
    end if;
  end if;

  if p.subscription_id is not null then
    a := public.hh_stripe('GET', 'subscriptions/' || p.subscription_id, '{"expand[0]": "latest_invoice"}');
    if a ? 'error' then
      update public.yard_plans set subscription_id = null, state = null, next_on = null, since = null where yard_id = p_yard;
    else
      perform public.hh_plan_save(p_yard, a);
    end if;
  end if;
  update public.yard_plans set checked_at = now() where yard_id = p_yard;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Free months for telling another yard
-- ---------------------------------------------------------------------------------------------------------------

-- A yard has made its first payment: the yard whose code it used gets its free months.
create or replace function public.hh_thank_referrer(p_yard text) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text;
  v_name text;
  v_sub jsonb;
  v_until date;
  u record;
  was text := coalesce(current_setting('hh.trusted', true), '');
begin
  select settings -> 'subscription' ->> 'referredBy', settings ->> 'name' into v_ref, v_name
    from public.yards where id = p_yard;
  select settings -> 'subscription' into v_sub from public.yards where id = v_ref for update;
  -- Until 2027 they were given as soon as the code was used, so only those still waiting are.
  if public.hh_free_for_good(v_ref) or not exists (
    select 1 from jsonb_array_elements(coalesce(v_sub -> 'referrals', '[]'::jsonb)) r
      where r ->> 'yardId' = p_yard and r ->> 'waiting' = 'true') then
    return;
  end if;

  -- After any it has already, or after what it has paid for.
  select greatest(public.hh_today(), public.hh_price_from(), (v_sub ->> 'freeUntil')::date,
      (select next_on from public.yard_plans where yard_id = v_ref and state = 'paying'))
    + make_interval(months => public.hh_free_months()) into v_until;

  perform set_config('hh.trusted', 'on', true);
  update public.yards set settings = jsonb_set(settings, '{subscription}', v_sub || jsonb_build_object(
      'freeUntil', v_until,
      'referrals', (select jsonb_agg(case when r.value ->> 'yardId' = p_yard then r.value - 'waiting' else r.value end
                                     order by r.ordinality)
                      from jsonb_array_elements(v_sub -> 'referrals') with ordinality r)))
    where id = v_ref;
  for u in select user_id from public.memberships where yard_id = v_ref and role = 'yard' loop
    perform public.hh_notify(v_ref, u.user_id::text, 'payment', 'referral-paid:' || p_yard,
      'You’ve earned ' || public.hh_free_months() || ' months free',
      coalesce(v_name, 'A yard') || ' made its first payment. Yours are free until ' || to_char(v_until, 'FMDD Mon YYYY') || '.',
      '/yard-settings?tab=Subscription');
  end loop;
  perform set_config('hh.trusted', was, true);

  -- If it pays already, its next payment moves on. If that can't be done now, the next check does it.
  begin
    perform 1 from public.yard_plans where yard_id = v_ref and subscription_id is not null for update skip locked;
    if found then
      perform public.hh_plan_check(v_ref);
      perform public.hh_plan_tell(v_ref);
    end if;
  exception when others then
    raise warning 'Free months for % aren’t with Stripe yet: %', v_ref, sqlerrm;
  end;
end;
$$;

-- Thanks another yard for telling this one about Hoof & Home, by its code. Its free months come with this yard's first
-- payment, unless one of the two is free for good: then there's nothing to earn, or no payment to earn it with. How many is
-- decided here: p_months is only there for older versions of the app, which send it.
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
  v_name text;
  v_paid boolean;
  v_earns boolean;
  u record;
begin
  if public.my_role(p_yard) is distinct from 'yard' then
    return jsonb_build_object('problem', 'Only the yard owner can do that.');
  end if;
  select yard_id into v_ref from public.yard_codes where referral_code = c;
  if v_ref is null then
    return jsonb_build_object('problem', 'That code isn’t recognised. Check it and try again.');
  end if;
  if exists (select 1 from public.memberships where yard_id = v_ref and user_id = auth.uid() and role = 'yard') then
    return jsonb_build_object('problem', 'That’s your own referral code. Share it with another yard.');
  end if;
  if exists (select 1 from public.yards where id = p_yard and settings -> 'subscription' ? 'referredBy') then
    return jsonb_build_object('problem', 'You’ve already used a referral code.');
  end if;
  select settings ->> 'name' into v_name from public.yards where id = p_yard;
  select settings ->> 'name' into v_ref_name from public.yards where id = v_ref;
  v_paid := exists (select 1 from public.yard_plans where yard_id = p_yard and first_paid is not null);
  v_earns := not public.hh_free_for_good(p_yard) and not public.hh_free_for_good(v_ref);

  perform set_config('hh.trusted', 'on', true);
  update public.yards
    set settings = jsonb_set(settings, '{subscription}',
      coalesce(settings -> 'subscription', '{}'::jsonb) || jsonb_build_object('referredBy', v_ref, 'referredByName', v_ref_name))
    where id = p_yard;
  update public.yards
    set settings = jsonb_set(settings, '{subscription}',
      coalesce(settings -> 'subscription', '{}'::jsonb) || jsonb_build_object(
        'referrals', coalesce(settings -> 'subscription' -> 'referrals', '[]'::jsonb) || jsonb_build_array(
          jsonb_strip_nulls(jsonb_build_object('yardId', p_yard, 'name', v_name, 'date', public.hh_today(),
            'waiting', case when v_earns then true end)))))
    where id = v_ref;

  if v_paid and v_earns then
    perform public.hh_thank_referrer(p_yard);
  else
    for u in select user_id from public.memberships where yard_id = v_ref and role = 'yard' loop
      perform public.hh_notify(v_ref, u.user_id::text, 'payment', 'referral:' || p_yard,
        coalesce(v_name, 'A yard') || ' used your code',
        case when v_earns then 'When they make their first payment, your next ' || public.hh_free_months() || ' months are free. '
          else '' end || 'Thank you for spreading the word!',
        '/yard-settings?tab=Subscription');
    end loop;
  end if;
  perform set_config('hh.trusted', '', true);
  return jsonb_build_object('name', v_ref_name, 'done', case
    when not v_earns then 'Thanks! We’ve told ' || coalesce(v_ref_name, 'that yard') || '.'
    else 'Thanks! ' || coalesce(v_ref_name, 'That yard') || ' gets ' || public.hh_free_months() || ' months free'
      || case when v_paid then '.' else ' when you make your first payment.' end
    end);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- What the app asks for
-- ---------------------------------------------------------------------------------------------------------------

-- How the yard stands, for its owner. Stripe is asked if p_fresh, if a payment page may have been finished, or if it hasn't
-- been asked since yesterday. If Stripe can't be reached, it's what was known before.
create or replace function public.yard_plan(p_yard text, p_fresh boolean default false) returns jsonb
language plpgsql
security definer
set search_path = public
set statement_timeout = '25s'
as $$
declare
  p public.yard_plans;
begin
  if public.my_role(p_yard) is distinct from 'yard' then
    raise exception 'Only the yard owner can see what the yard pays.' using errcode = '42501';
  end if;
  insert into public.yard_plans (yard_id) values (p_yard) on conflict do nothing;
  select * into p from public.yard_plans where yard_id = p_yard for update skip locked;
  if found then -- if not, something else is asking about it right now
    if p_fresh or p.session_id is not null or p.checked_at is null or p.checked_at < now() - interval '12 hours' then
      begin
        perform public.hh_plan_check(p_yard);
      exception when others then
        raise warning 'Couldn’t ask about %. %', p_yard, sqlerrm;
      end;
    end if;
    perform public.hh_plan_tell(p_yard);
  end if;
  return (select plan from public.yard_codes where yard_id = p_yard);
end;
$$;

-- What to say when a page of Stripe's can't be opened. Admins are told why, to put the set-up right.
create or replace function public.hh_plan_problem(p_why text) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('problem', 'We couldn’t open the payment page just now. Try again in a few minutes.'
    || case when public.am_i_admin() then ' (' || p_why || ')' else '' end);
$$;

-- Whether an address is one to come back to from Stripe's pages: a proper web page, or the app on a developer's computer.
create or replace function public.hh_way_back(p_address text) returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(p_address ~ '^(https://|http://(localhost|127\.0\.0\.1)[:/])', false) $$;

-- Stripe's page for changing the card, seeing receipts and stopping.
create or replace function public.manage_yard_plan(p_yard text, p_back text) returns jsonb
language plpgsql
security definer
set search_path = public
set statement_timeout = '25s'
as $$
declare
  v_customer text;
  a jsonb;
begin
  if public.my_role(p_yard) is distinct from 'yard' then
    return jsonb_build_object('problem', 'Only the yard owner can do that.');
  end if;
  if not public.hh_way_back(p_back) then
    return jsonb_build_object('problem', 'That page can’t be come back to.');
  end if;
  select customer_id into v_customer from public.yard_plans where yard_id = p_yard;
  if v_customer is null or public.hh_payments() not in ('live', 'test') then
    return jsonb_build_object('problem', 'There aren’t any payments to manage yet.');
  end if;
  a := public.hh_stripe('POST', 'billing_portal/sessions', jsonb_build_object(
    'customer', v_customer, 'return_url', p_back, 'configuration', public.hh_stripe_portal()));
  if a ? 'error' then
    return public.hh_plan_problem(a -> 'error' ->> 'message');
  end if;
  return jsonb_build_object('url', a ->> 'url');
exception when others then
  raise warning 'Couldn’t open the page to manage %. %', p_yard, sqlerrm;
  return public.hh_plan_problem(sqlerrm);
end;
$$;

-- Stripe's page for setting the payment up. It goes on to p_paid once that's done, or p_back if they change their mind.
create or replace function public.pay_for_yard(p_yard text, p_paid text, p_back text) returns jsonb
language plpgsql
security definer
set search_path = public
set statement_timeout = '40s'
as $$
declare
  y jsonb;
  p public.yard_plans;
  v_trying boolean := public.hh_trying(p_yard);
  v_free date;
  v_fields jsonb;
  a jsonb;
begin
  if public.my_role(p_yard) is distinct from 'yard' then
    return jsonb_build_object('problem', 'Only the yard owner can do that.');
  end if;
  select settings into y from public.yards where id = p_yard;
  v_free := greatest(case when not v_trying then (y -> 'subscription' ->> 'freeUntil')::date end, public.hh_today());
  if public.hh_free_for_good(p_yard) and not v_trying then
    return jsonb_build_object('problem', 'Your yard is free for good, so there’s nothing to pay.');
  elsif public.hh_today() < public.hh_price_from() and not v_trying then
    return jsonb_build_object('problem',
      'It’s free until ' || to_char(public.hh_price_from(), 'FMDD FMMonth') || ', so there’s nothing to set up yet.');
  elsif not public.hh_plan_open(p_yard) then
    return jsonb_build_object('problem', 'Payments aren’t open yet. You’ll be told when they are.');
  elsif y -> 'closing' ->> 'deleteOn' is not null then
    return jsonb_build_object('problem', 'This yard is being removed, so there’s nothing to pay.');
  elsif v_free - public.hh_today() in (1, 2) then
    -- Stripe can only put a first payment off by more than two days.
    return jsonb_build_object('problem',
      'You’re free until ' || to_char(v_free, 'FMDD FMMonth') || '. Come back then to set up your payment.');
  elsif not public.hh_way_back(p_paid) or not public.hh_way_back(p_back) then
    return jsonb_build_object('problem', 'That page can’t be come back to.');
  end if;

  -- One at a time: if they press twice, the second waits here for the first.
  insert into public.yard_plans (yard_id) values (p_yard) on conflict do nothing;
  perform 1 from public.yard_plans where yard_id = p_yard for update;

  -- They may have paid already, on another phone or on a page they opened earlier.
  perform public.hh_plan_check(p_yard);
  select * into p from public.yard_plans where yard_id = p_yard;
  if p.state in ('paying', 'ending') then
    return jsonb_build_object('done', 'Your payments are already set up');
  elsif p.state = 'late' then
    return public.manage_yard_plan(p_yard, p_back);
  end if;

  -- A page they opened earlier and left is closed first, so that nobody can pay on both.
  if p.session_id is not null then
    begin
      perform public.hh_stripe('POST', 'checkout/sessions/' || p.session_id || '/expire');
    exception when others then
      raise warning 'Couldn’t close the last payment page for %. %', p_yard, sqlerrm;
      return jsonb_build_object('problem',
        'You already have a payment page open. Finish paying there, or try again in a few minutes.');
    end;
  end if;

  v_fields := jsonb_build_object(
    'mode', 'subscription',
    'line_items[0][price]', public.hh_stripe_price(),
    'line_items[0][quantity]', '1',
    'payment_method_types[0]', 'card', -- which takes in Apple Pay and Google Pay, but not ways to borrow it
    'success_url', p_paid,
    'cancel_url', p_back,
    'client_reference_id', p_yard,
    'metadata[yard_id]', p_yard,
    'subscription_data[metadata][yard_id]', p_yard,
    'subscription_data[description]', 'Hoof & Home for ' || left(coalesce(y ->> 'name', 'your yard'), 200),
    'subscription_data[trial_end]', case when v_free > public.hh_today() then public.hh_seconds(v_free) end,
    'allow_promotion_codes', 'true',
    'locale', 'en-GB',
    'custom_text[submit][message]', 'One price for the whole of ' || left(coalesce(y ->> 'name', 'your yard'), 200)
      || '. You can stop at any time, in Yard settings.',
    'branding_settings[display_name]', 'Hoof & Home',
    'branding_settings[button_color]', '#1B3526',
    'branding_settings[background_color]', '#FDF9F3',
    'branding_settings[border_style]', 'rounded');
  if p.customer_id is not null then
    a := public.hh_stripe('POST', 'checkout/sessions', v_fields || jsonb_build_object('customer', p.customer_id));
  end if;
  if a is null or a ? 'error' then -- new to Stripe, or it has forgotten them
    a := public.hh_stripe('POST', 'checkout/sessions', v_fields || jsonb_build_object(
      'customer_email', (select email from auth.users where id = auth.uid())));
  end if;
  if a ? 'error' then
    raise exception '%', a -> 'error' ->> 'message';
  end if;
  update public.yard_plans set session_id = a ->> 'id' where yard_id = p_yard;
  return jsonb_build_object('url', a ->> 'url');
exception when others then
  raise warning 'Couldn’t open the payment page for %. %', p_yard, sqlerrm;
  return public.hh_plan_problem(sqlerrm);
end;
$$;

-- Asks Stripe about every yard at once: each night, and when an admin opens the admin page. It notices what nobody has
-- opened the app to see, such as a payment that failed, and stops the payments of yards that have been deleted.
create or replace function public.check_plans() returns jsonb
language plpgsql
security definer
set search_path = public
set statement_timeout = '110s'
as $$
declare
  v_all jsonb := '[]'::jsonb;
  v_last text;
  v_changed integer;
  a jsonb;
  y record;
begin
  if auth.uid() is not null and not public.am_i_admin() then
    raise exception 'Only Hoof & Home admins can do this.' using errcode = '42501';
  end if;

  if public.hh_payments() in ('live', 'test') then
    begin
      loop
        a := public.hh_stripe('GET', 'subscriptions', jsonb_strip_nulls(jsonb_build_object(
          'status', 'all', 'limit', '100', 'expand[0]', 'data.latest_invoice', 'starting_after', v_last)));
        v_all := v_all || (a -> 'data');
        exit when a ->> 'has_more' is distinct from 'true';
        v_last := a -> 'data' -> -1 ->> 'id';
      end loop;
    exception when others then
      raise warning 'Couldn’t ask about every yard. %', sqlerrm;
      return jsonb_build_object('problem', sqlerrm);
    end;

    -- Each yard's newest, or the one that's still going if it has stopped and started.
    for y in
      select distinct on (yard) yard, sub, exists (select 1 from public.yards where id = yard) as here
        from (select value as sub, value -> 'metadata' ->> 'yard_id' as yard from jsonb_array_elements(v_all)) subs
        where yard is not null
        order by yard, public.hh_plan_state(sub) = 'ended', (sub ->> 'created')::bigint desc
    loop
      begin
        if y.here then
          insert into public.yard_plans (yard_id) values (y.yard) on conflict do nothing;
          perform 1 from public.yard_plans where yard_id = y.yard for update;
          perform public.hh_plan_save(y.yard, y.sub);
        elsif exists (select 1 from public.yard_plans where yard_id = y.yard) then -- a yard this database has deleted
          perform public.hh_plan_settle(y.yard, y.sub);
          delete from public.yard_plans where yard_id = y.yard;
        end if;
      exception when others then
        raise warning 'Couldn’t check %. %', y.yard, sqlerrm;
      end;
    end loop;
    delete from public.yard_plans p
      where p.subscription_id is null and not exists (select 1 from public.yards where id = p.yard_id);
  end if;

  select count(*) filter (where public.hh_plan_tell(yard_id)) into v_changed from public.yard_codes;
  return jsonb_build_object('changed', v_changed);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- The admin page: the same as in 20261220000000_admin.sql, with how each yard's payments are going, and whether Stripe is
-- connected.
-- ---------------------------------------------------------------------------------------------------------------

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_people jsonb;
  v_yards jsonb;
  v_horses jsonb;
  v_totals jsonb;
begin
  if not public.am_i_admin() then
    raise exception 'Only Hoof & Home admins can see this.' using errcode = '42501';
  end if;

  -- Each login, with their name and phone (from any yard they're in) and every yard they belong to.
  select coalesce(jsonb_agg(p order by p ->> 'joined' desc), '[]'::jsonb) into v_people
  from (
    select jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'confirmed', u.email_confirmed_at is not null,
      'joined', u.created_at,
      'lastLogin', u.last_sign_in_at,
      'name', (select r.data ->> 'name' from public.records r
                where r.kind = 'users' and r.id = u.id::text order by r.updated_at desc limit 1),
      'phone', (select r.data ->> 'phone' from public.records r
                 where r.kind = 'users' and r.id = u.id::text order by r.updated_at desc limit 1),
      'yards', coalesce((
        select jsonb_agg(jsonb_build_object('name', coalesce(y.settings ->> 'name', 'Unnamed yard'), 'role', m.role)
                         order by m.created_at)
        from public.memberships m join public.yards y on y.id = m.yard_id
        where m.user_id = u.id), '[]'::jsonb)
    ) as p
    from auth.users u
  ) people;

  select coalesce(jsonb_agg(x order by x ->> 'created' desc), '[]'::jsonb) into v_yards
  from (
    select jsonb_build_object(
      'id', y.id,
      'name', coalesce(y.settings ->> 'name', 'Unnamed yard'),
      'created', y.created_at,
      'deleteOn', y.settings -> 'closing' ->> 'deleteOn',
      'plan', (select c.plan from public.yard_codes c where c.yard_id = y.id),
      'freeUntil', y.settings -> 'subscription' ->> 'freeUntil',
      'owner', (select coalesce(r.data ->> 'name', u.email) from public.memberships m
                  join auth.users u on u.id = m.user_id
                  left join public.records r on r.kind = 'users' and r.yard_id = y.id and r.id = m.user_id::text
                 where m.yard_id = y.id and m.role = 'yard' order by m.created_at limit 1),
      'horseOwners', (select count(*) from public.memberships m where m.yard_id = y.id and m.role = 'owner'),
      'staff', (select count(*) from public.memberships m where m.yard_id = y.id and m.role = 'staff'),
      'horses', (select count(*) from public.records r where r.yard_id = y.id and r.kind = 'horses')
    ) as x
    from public.yards y
  ) yards;

  select coalesce(jsonb_agg(x order by x ->> 'yard', x ->> 'name'), '[]'::jsonb) into v_horses
  from (
    select jsonb_build_object(
      'id', h.yard_id || '/' || h.id,
      'name', h.data ->> 'name',
      'yard', coalesce(y.settings ->> 'name', 'Unnamed yard'),
      'owner', o.data ->> 'name'
    ) as x
    from public.records h
    join public.yards y on y.id = h.yard_id
    left join public.records o on o.kind = 'users' and o.yard_id = h.yard_id and o.id = h.data ->> 'ownerId'
    where h.kind = 'horses'
  ) horses;

  select jsonb_build_object(
    'people', (select count(*) from auth.users),
    'newThisWeek', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'yards', (select count(*) from public.yards),
    'horses', (select count(*) from public.records where kind = 'horses')
  ) into v_totals;

  return jsonb_build_object('totals', v_totals, 'people', v_people, 'yards', v_yards, 'horses', v_horses,
    'payments', public.hh_payments());
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Who may use what
-- ---------------------------------------------------------------------------------------------------------------

revoke execute on function
  public.hh_price(), public.hh_price_from(), public.hh_free_months(), public.hh_for_good(), public.hh_today(),
  public.hh_in_time(timestamptz), public.hh_free_for_good(text), public.yards_before_insert(), public.hh_day(text),
  public.hh_seconds(date), public.hh_escape(text), public.hh_stripe_key(), public.hh_payments(), public.hh_plan_open(text),
  public.hh_trying(text), public.hh_stripe(text, text, jsonb), public.hh_stripe_price(), public.hh_stripe_portal(),
  public.hh_plan_state(jsonb), public.hh_plan_next(jsonb), public.hh_plan_since(jsonb, date), public.hh_plan_tell(text),
  public.hh_plan_settle(text, jsonb), public.hh_plan_save(text, jsonb), public.hh_plan_check(text),
  public.hh_thank_referrer(text), public.hh_plan_problem(text), public.hh_way_back(text)
  from public, anon, authenticated;

revoke execute on function
  public.yard_plan(text, boolean), public.pay_for_yard(text, text, text), public.manage_yard_plan(text, text),
  public.check_plans(), public.apply_referral(text, text, integer), public.admin_overview()
  from public, anon;
grant execute on function
  public.yard_plan(text, boolean), public.pay_for_yard(text, text, text), public.manage_yard_plan(text, text),
  public.check_plans(), public.apply_referral(text, text, integer), public.admin_overview()
  to authenticated;

-- Each night, after closed yards have been cleared away (needs the pg_cron extension, as the daily clean-up does).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hoofandhome-check-plans', '30 3 * * *', 'select public.check_plans()');
  end if;
end;
$$;
