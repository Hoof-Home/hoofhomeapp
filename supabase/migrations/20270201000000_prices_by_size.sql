-- What a yard pays from 1 February 2027: by how many horses it has. £10 a month for up to 20, £25 for 21 to 40, and £45 for
-- more than 40. Until then it's £10 a month for any yard, as in 20270101000000_yard_plans.sql.
--
-- A yard that puts its card in by the end of 31 January stays at £10 a month for good, however many horses it comes to have.
-- Yards that signed up before 2 January never pay, as before.
--
-- Run this after the earlier files in this folder, and before 1 February 2027: until it has been run, every new yard pays £10
-- a month. Nothing changes before that day, and running it twice does no harm. There's nothing to do in Stripe: the new prices
-- are made there the first time a yard needs them.
--
-- To let any other yard stay at £10 for good, open its subscription in Stripe and add keeps to its metadata, with the value
-- yes. To give one a price of its own, change it there: that's left alone.

do $$
begin
  if to_regprocedure('public.hh_free_for_good(text)') is null then
    raise exception 'Run 20270101000000_yard_plans.sql first. If you have before, run it again: there’s a newer version of it.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- The prices. The app shows people the same numbers from src/data/plan.ts, so change them there too. Yards that pay by size
-- move to a new price from their next payment that's at least a week away.
-- ---------------------------------------------------------------------------------------------------------------

-- What a yard pays each month, in pence, by how many horses it has. The last is for any more than that.
create or replace function public.hh_sizes() returns table (up_to integer, pence integer)
language sql immutable set search_path = '' as $$ values (20, 1000), (40, 2500), (null, 4500) $$;

-- The first day of that. A yard whose card is in before then pays hh_price() for good.
create or replace function public.hh_sizes_from() returns date
language sql immutable set search_path = '' as $$ select date '2027-02-01' $$;

-- "£25", as people read it.
create or replace function public.hh_pounds(p_pence integer) returns text
language sql immutable set search_path = ''
as $$ select '£' || case when p_pence % 100 = 0 then (p_pence / 100)::text else to_char(p_pence / 100.0, 'FM999990.00') end $$;

-- How many horses each price is for: "up to 20", "21 to 40", "more than 40".
create or replace function public.hh_size_words(p_pence integer) returns text
language sql immutable set search_path = ''
as $$
  select case when below is null then 'up to ' || up_to when up_to is null then 'more than ' || below
      else below + 1 || ' to ' || up_to end
    from (select *, lag(up_to) over (order by up_to nulls last) as below from public.hh_sizes()) s
    where pence = p_pence;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- What's kept
-- ---------------------------------------------------------------------------------------------------------------

alter table public.yard_plans
  add column if not exists kept boolean, -- its card was in before the price went by size, so it pays the one price for good
  add column if not exists price integer, -- what Stripe takes each month, in pence, from its next payment
  add column if not exists was jsonb; -- what it was before, if that has changed: see YardPlan in src/data/types.ts

-- The day yards could first pay, which is when the live key was first seen. It has one row, once they can.
create table if not exists public.yard_payments_open (
  only_one boolean primary key default true check (only_one),
  since date not null
);
alter table public.yard_payments_open enable row level security;
revoke all on public.yard_payments_open from public, anon, authenticated;

-- They could already, if anyone has.
insert into public.yard_payments_open (since)
  select min(first_paid) from public.yard_plans where live having min(first_paid) is not null
  on conflict do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- What each yard pays
-- ---------------------------------------------------------------------------------------------------------------

-- The last day this yard can put its card in and pay the one price for good, if it still can: the day before the price goes by
-- size. If payments only open after that, yards that had signed up by then get two weeks from the day they do.
create or replace function public.hh_keep_by(p_yard text) returns date
language sql
stable
security definer
set search_path = public
as $$
  select case
      when public.hh_today() < public.hh_sizes_from() then public.hh_sizes_from() - 1
      when o.since >= public.hh_sizes_from() and public.hh_today() <= o.since + 14
        and (y.created_at at time zone 'Europe/London')::date < public.hh_sizes_from() then o.since + 14
    end
    from public.yards y
      cross join (select coalesce((select since from public.yard_payments_open), public.hh_today()) as since) o
    where y.id = p_yard;
$$;

-- What a yard should pay each month, in pence: the one price for good if its card was in soon enough, or still would be, and
-- otherwise by how many horses it has.
create or replace function public.hh_yard_price(p_yard text) returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.yard_plans where yard_id = p_yard and kept) or public.hh_keep_by(p_yard) is not null
      then public.hh_price()
    else (
      select s.pence from public.hh_sizes() s
        where s.up_to is null
          or s.up_to >= (select count(*) from public.records where yard_id = p_yard and kind = 'horses')
        order by s.up_to nulls last limit 1)
  end;
$$;

-- A price as Stripe knows it, which is made the first time it's needed. There was only one before.
drop function if exists public.hh_stripe_price();
create or replace function public.hh_stripe_price(p_pence integer) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := 'hoof_and_home_' || p_pence;
  a jsonb := public.hh_stripe('GET', 'prices',
    jsonb_build_object('lookup_keys[0]', v_name, 'active', 'true', 'limit', '1'));
begin
  if a -> 'data' -> 0 ->> 'id' is null then
    a := jsonb_build_object('data', jsonb_build_array(public.hh_stripe('POST', 'prices', jsonb_build_object(
      'lookup_key', v_name,
      'transfer_lookup_key', 'true',
      'currency', 'gbp',
      'unit_amount', p_pence,
      'recurring[interval]', 'month',
      'tax_behavior', 'inclusive',
      -- The first price is also what a yard pays that keeps it for good, whatever its size.
      'product_data[name]', 'Hoof & Home'
        || case when p_pence <> public.hh_price() then ' (' || public.hh_size_words(p_pence) || ' horses)' else '' end,
      'product_data[statement_descriptor]', 'HOOF AND HOME'))));
  end if;
  return a -> 'data' -> 0 ->> 'id';
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- How a yard's payments are going: the same as in 20270101000000_yard_plans.sql, with what each yard pays
-- ---------------------------------------------------------------------------------------------------------------

-- Puts how a yard stands where the app reads it. Says whether that changed anything.
create or replace function public.hh_plan_tell(p_yard text) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pays boolean := not public.hh_free_for_good(p_yard) or public.hh_trying(p_yard); -- or will, once it has set that up
  v jsonb;
begin
  if public.hh_payments() = 'live' then
    insert into public.yard_payments_open (since) values (public.hh_today()) on conflict do nothing;
  end if;
  select jsonb_strip_nulls(jsonb_build_object(
      'on', public.hh_plan_open(p_yard), 'trying', case when public.hh_trying(p_yard) then true end,
      'state', p.state, 'next', p.next_on, 'since', p.since,
      -- What it would pay if it started now. Once it has, that's for Stripe to say, so there isn't one until it's been asked.
      'price', case when v_pays then
        trim_scale(case when started then p.price else public.hh_yard_price(p_yard) end / 100.0) end,
      'was', case when started then p.was end,
      'kept', case when p.kept then true end,
      'keepBy', case when v_pays and not started and p.kept is not true then public.hh_keep_by(p_yard) end))
    into v from (select p_yard as id) y
      left join public.yard_plans p on p.yard_id = y.id and (p.live or public.hh_payments() <> 'live')
      cross join lateral (select coalesce(p.state, 'ended') <> 'ended' as started) s;
  update public.yard_codes set plan = v where yard_id = p_yard and plan is distinct from v;
  return found;
end;
$$;

-- Moves a yard to the price it should pay, from its next payment, and gives back the subscription as it is then. It hears at
-- least a week before a price goes up: if the next payment is sooner than that, it's from the one after. If Stripe won't have
-- it, the rest of what's known about the yard is still noted down, and it's tried again at the next check.
create or replace function public.hh_plan_resize(p_yard text, p_sub jsonb) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb := p_sub -> 'items' -> 'data' -> 0;
  v_now integer := (v_item -> 'price' ->> 'unit_amount')::integer; -- what it pays each month, in pence
  v_new integer := public.hh_yard_price(p_yard);
  a jsonb;
begin
  if public.hh_plan_state(p_sub) = 'paying'
     -- Any other price is one that somebody has given this yard in Stripe, so it's left alone.
     and v_item -> 'price' ->> 'lookup_key' like 'hoof\_and\_home\_%'
     and (v_new < v_now or (v_new > v_now and public.hh_plan_next(p_sub) >= public.hh_today() + 7)) then
    a := public.hh_stripe('POST', 'subscriptions/' || (p_sub ->> 'id'), jsonb_build_object(
      'items[0][id]', v_item ->> 'id', -- without this, Stripe would add the new price to the old one
      'items[0][price]', public.hh_stripe_price(v_new),
      'proration_behavior', 'none', -- nothing for the part of a month that's left
      'trial_end', case when p_sub ->> 'status' = 'trialing' then p_sub ->> 'trial_end' end, -- any free months go on
      'expand[0]', 'latest_invoice'));
  end if;
  return case when a is null or a ? 'error' then p_sub else a end;
exception when others then
  raise warning 'Couldn’t change the price for %. %', p_yard, sqlerrm;
  return p_sub;
end;
$$;

-- Tells the yard's owners that its price is changing, from its next payment.
create or replace function public.hh_price_changes(p_yard text, p_from integer, p_to integer, p_on date) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day text := to_char(p_on, 'FMDD FMMonth');
  v_horses bigint := (select count(*) from public.records where yard_id = p_yard and kind = 'horses');
  v_have text := 'you have ' || v_horses || case when v_horses = 1 then ' horse' else ' horses' end || ' in the app';
  v_title text;
  v_body text;
  u record;
begin
  if p_to > p_from then
    v_title := 'Your price goes up to ' || public.hh_pounds(p_to) || ' a month';
    v_body := 'From ' || v_day || ', as ' || v_have || ' and ' || public.hh_pounds(p_from) || ' a month is for '
      || public.hh_size_words(p_from) || '. If any of them have left, take them off before then.';
  elsif p_to < p_from then
    v_title := 'Your price goes down to ' || public.hh_pounds(p_to) || ' a month';
    v_body := 'From ' || v_day || ', as ' || v_have || '.';
  else
    v_title := 'Your price is staying at ' || public.hh_pounds(p_to) || ' a month';
    v_body := 'It isn’t changing on ' || v_day || ' after all, as ' || v_have || '.';
  end if;
  if public.hh_yard_price(p_yard) is distinct from p_to or p_from not in (select pence from public.hh_sizes()) then
    v_body := 'From ' || v_day || '.'; -- it's not to do with how many horses it has: somebody has changed it in Stripe
  end if;
  for u in select user_id from public.memberships where yard_id = p_yard and role = 'yard' loop
    perform public.hh_notify(p_yard, u.user_id::text, 'payment', 'price-change:' || p_on || ':' || p_to, v_title, v_body,
      '/yard-settings?tab=Subscription');
  end loop;
end;
$$;

-- Notes down what Stripe says about a yard's subscription.
create or replace function public.hh_plan_save(p_yard text, p_sub jsonb) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.yard_plans;
  s jsonb;
  v_price integer;
  v_from integer;
  v_was jsonb;
begin
  -- Its card was in before the price went by size, or it had opened the page to do it. That has to be known first.
  update public.yard_plans set kept = true
    where yard_id = p_yard and kept is not true
      and (p_sub -> 'metadata' ->> 'keeps' = 'yes' or public.hh_day(p_sub ->> 'created') < public.hh_sizes_from());
  s := public.hh_plan_resize(p_yard, public.hh_plan_settle(p_yard, p_sub));

  select * into p from public.yard_plans where yard_id = p_yard;
  v_price := (s -> 'items' -> 'data' -> 0 -> 'price' ->> 'unit_amount')::integer;
  if p.subscription_id = s ->> 'id' then
    v_from := p.price;
    v_was := coalesce(p.was, '[]');
    if v_from <> v_price then
      -- If its last change hasn't come round yet, it's as if that had never been.
      if (v_was -> -1 ->> 'until')::date > public.hh_today() then
        v_from := (v_was -> -1 ->> 'price')::numeric * 100;
        v_was := v_was - (jsonb_array_length(v_was) - 1);
      end if;
      if v_from <> v_price then
        v_was := v_was || jsonb_build_object('price', trim_scale(v_from / 100.0), 'until', public.hh_plan_next(s));
      end if;
      if public.hh_plan_state(s) = 'paying' then
        perform public.hh_price_changes(p_yard, v_from, v_price, public.hh_plan_next(s));
      end if;
    end if;
  end if;

  update public.yard_plans set
    live = (s ->> 'livemode')::boolean,
    customer_id = s ->> 'customer',
    subscription_id = s ->> 'id',
    state = public.hh_plan_state(s),
    next_on = public.hh_plan_next(s),
    since = public.hh_plan_since(s, since),
    price = v_price,
    was = nullif(v_was, '[]'),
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
        state = null, next_on = null, since = null, first_paid = null, kept = null, price = null, was = null
      where yard_id = p_yard returning * into p;
  end if;

  if p.session_id is not null then
    a := public.hh_stripe('GET', 'checkout/sessions/' || p.session_id);
    if a ->> 'status' = 'complete' then
      update public.yard_plans
        set session_id = null, customer_id = a ->> 'customer', subscription_id = a ->> 'subscription', price = null, was = null
        where yard_id = p_yard returning * into p;
    elsif a ? 'error' or a ->> 'status' = 'expired' then
      update public.yard_plans set session_id = null where yard_id = p_yard returning * into p;
    end if;
  end if;

  if p.subscription_id is not null then
    a := public.hh_stripe('GET', 'subscriptions/' || p.subscription_id, '{"expand[0]": "latest_invoice"}');
    if a ? 'error' then
      update public.yard_plans set subscription_id = null, state = null, next_on = null, since = null, price = null, was = null
        where yard_id = p_yard;
    else
      perform public.hh_plan_save(p_yard, a);
    end if;
  end if;
  update public.yard_plans set checked_at = now() where yard_id = p_yard;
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
  v_price integer;
  v_keeps boolean;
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

  -- The page can be finished up to a day later, so if it's opened in time to keep the one price, that's noted on it.
  v_price := public.hh_yard_price(p_yard);
  v_keeps := p.kept is true or public.hh_keep_by(p_yard) is not null;
  v_fields := jsonb_build_object(
    'mode', 'subscription',
    'line_items[0][price]', public.hh_stripe_price(v_price),
    'line_items[0][quantity]', '1',
    'payment_method_types[0]', 'card', -- which takes in Apple Pay and Google Pay, but not ways to borrow it
    'success_url', p_paid,
    'cancel_url', p_back,
    'client_reference_id', p_yard,
    'metadata[yard_id]', p_yard,
    'subscription_data[metadata][yard_id]', p_yard,
    'subscription_data[metadata][keeps]', case when v_keeps then 'yes' end,
    'subscription_data[description]', 'Hoof & Home for ' || left(coalesce(y ->> 'name', 'your yard'), 200),
    'subscription_data[trial_end]', case when v_free > public.hh_today() then public.hh_seconds(v_free) end,
    'allow_promotion_codes', 'true',
    'locale', 'en-GB',
    'custom_text[submit][message]', case when v_keeps then
        'One price for the whole of ' || left(coalesce(y ->> 'name', 'your yard'), 200)
          || ', however many horses, for as long as you’re with us.'
      else
        'It goes by how many horses you have in the app. Each month it’s '
          || (select string_agg(public.hh_pounds(pence) || ' for ' || public.hh_size_words(pence), ', ' order by up_to nulls last)
                from public.hh_sizes())
          || '. We’ll tell you at least a week before yours goes up.'
      end || ' You can stop at any time, in Yard settings.',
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

-- ---------------------------------------------------------------------------------------------------------------
-- Who may use what
-- ---------------------------------------------------------------------------------------------------------------

revoke execute on function
  public.hh_sizes(), public.hh_sizes_from(), public.hh_pounds(integer), public.hh_size_words(integer), public.hh_keep_by(text),
  public.hh_yard_price(text), public.hh_stripe_price(integer), public.hh_plan_tell(text), public.hh_plan_resize(text, jsonb),
  public.hh_price_changes(text, integer, integer, date), public.hh_plan_save(text, jsonb), public.hh_plan_check(text)
  from public, anon, authenticated;

revoke execute on function public.pay_for_yard(text, text, text) from public, anon;
grant execute on function public.pay_for_yard(text, text, text) to authenticated;

-- Each yard's price, so that the app has it from now on, and not only once its owner next opens it.
do $$
begin
  perform public.hh_plan_tell(yard_id) from public.yard_codes;
end;
$$;
