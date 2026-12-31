-- A stand-in for Stripe, which takes the yards' monthly payments, and for the two parts of Supabase it's reached with: the
-- Vault, where the secret key is kept, and the "http" add-on. It knows only what supabase/migrations asks Stripe for, and
-- answers with only what's looked at.
--
-- A test chooses the key and the day by setting tests.stripe_key and tests.today. With no key, payments aren't open yet,
-- which is how things are for every test that isn't about them.
create schema vault;
create view vault.decrypted_secrets as
  select * from (values
    ('stripe_secret_key', current_setting('tests.stripe_key', true)),
    ('loops_api_key', current_setting('tests.loops_key', true))) s (name, decrypted_secret)
  where coalesce(decrypted_secret, '') <> '';

create schema extensions;
create domain extensions.http_method as text check (value in ('GET', 'POST'));
create type extensions.http_header as (field varchar, value varchar);
create type extensions.http_request as
  (method extensions.http_method, uri varchar, headers extensions.http_header[], content_type varchar, content varchar);
create type extensions.http_response as (status integer, content_type varchar, headers extensions.http_header[], content varchar);
create function extensions.http_header(field varchar, value varchar) returns extensions.http_header
  language sql as $$ select $1, $2 $$;
create function extensions.http_set_curlopt(curlopt varchar, value varchar) returns boolean language sql as $$ select true $$;

create schema stripe;
create table stripe.things (id text primary key, kind text, made serial, data jsonb);
-- What it has been asked, for a test to look at.
create table stripe.asked (n serial, what text, fields jsonb);

create function stripe.today() returns date language sql stable as $$
  select coalesce(nullif(current_setting('tests.today', true), '')::date, (now() at time zone 'Europe/London')::date) $$;
create function stripe.seconds(day date) returns bigint language sql stable as $$
  select extract(epoch from (day + time '12:00') at time zone 'Europe/London')::bigint $$;
create function stripe.read(p text) returns text language sql as $$
  select convert_from(decode(replace(p, '%', ''), 'hex'), 'UTF8') $$;
create function stripe.make(p_kind text, p_prefix text, p_data jsonb) returns jsonb language sql as $$
  insert into stripe.things (id, kind, data)
    select n.id, p_kind, p_data || jsonb_build_object('id', n.id, 'livemode', current_setting('tests.stripe_key', true) like 'sk_live_%')
    from (select p_prefix || replace(gen_random_uuid()::text, '-', '') as id) n
    returning data $$;
create function stripe.change(p_id text, p_data jsonb) returns jsonb language sql as $$
  update stripe.things set data = data || p_data where id = p_id returning data $$;

-- What someone's paying for, which starts today.
create function stripe.month(p_until bigint, p_item jsonb) returns jsonb language sql stable as $$
  select jsonb_build_object('data', jsonb_build_array(p_item || jsonb_build_object(
    'current_period_start', stripe.seconds(stripe.today()), 'current_period_end', p_until))) $$;
create function stripe.price(p_id text) returns jsonb language sql as $$
  select jsonb_build_object('price', data) from stripe.things where kind = 'prices' and id = p_id $$;
-- An invoice that has been paid, for what they're paying for.
create function stripe.paid(p_item jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object('status', 'paid', 'amount_paid', (p_item -> 'price' ->> 'unit_amount')::integer) $$;

-- Someone puts their card in on a payment page.
create function stripe.finish(p_session text) returns void language plpgsql as $$
declare
  f jsonb;
  v_free bigint;
  v_item jsonb;
  s jsonb;
  v_customer text;
begin
  select data -> 'fields' into f from stripe.things where id = p_session and data ->> 'status' = 'open';
  if f is null then raise exception 'That payment page isn’t open'; end if;
  v_free := (f ->> 'subscription_data[trial_end]')::bigint;
  v_item := stripe.price(f ->> 'line_items[0][price]') || jsonb_build_object('id', 'si_' || p_session);
  v_customer := coalesce(f ->> 'customer', stripe.make('customer', 'cus_', '{}') ->> 'id');
  s := stripe.make('subscriptions', 'sub_', jsonb_build_object(
    'customer', v_customer,
    'metadata', (select jsonb_object_agg(btrim(substr(key, 28), '[]'), value) from jsonb_each(f)
                  where key like 'subscription\_data[metadata]%'),
    'status', case when v_free is null then 'active' else 'trialing' end,
    'start_date', stripe.seconds(stripe.today()),
    'created', stripe.seconds(stripe.today()),
    'trial_end', v_free,
    'items', stripe.month(coalesce(v_free, stripe.seconds((stripe.today() + interval '1 month')::date)), v_item),
    'latest_invoice', stripe.paid(case when v_free is null then v_item else '{"price": {"unit_amount": 0}}' end)));
  perform stripe.change(p_session, jsonb_build_object('status', 'complete', 'customer', v_customer, 'subscription', s ->> 'id'));
end $$;

-- A yard's newest subscription, and what it pays for.
create function stripe.sub(p_yard text) returns jsonb language sql as $$
  select data from stripe.things where kind = 'subscriptions' and data -> 'metadata' ->> 'yard_id' = p_yard order by made desc limit 1 $$;
create function stripe.item(p_yard text) returns jsonb language sql as $$ select stripe.sub(p_yard) -> 'items' -> 'data' -> 0 $$;

-- What happens to it at Stripe, whether or not the app has heard yet.
create function stripe.happens(p_yard text, p_change jsonb) returns void language sql as $$
  update stripe.things set data = data || p_change where id = stripe.sub(p_yard) ->> 'id' $$;
create function stripe.payment_fails(p_yard text) returns void language sql as $$
  select stripe.happens(p_yard, jsonb_build_object('status', 'past_due', 'latest_invoice',
    stripe.make('invoices', 'in_', '{"status": "open", "amount_paid": 0, "auto_advance": true}'))) $$;
-- The month's payment is taken.
create function stripe.payment_works(p_yard text) returns void language sql as $$
  select stripe.happens(p_yard, jsonb_build_object('status', 'active', 'latest_invoice', stripe.paid(stripe.item(p_yard)),
    'items', stripe.month(stripe.seconds((stripe.today() + interval '1 month')::date), stripe.item(p_yard)))) $$;
-- The month comes to nothing, as they have a promotion code for it.
create function stripe.code_makes_it_free(p_yard text) returns void language sql as $$
  select stripe.payment_works(p_yard);
  select stripe.happens(p_yard, '{"latest_invoice": {"status": "paid", "amount_paid": 0}}') $$;
-- They press "Cancel" on Stripe's page, so it stops when what they've paid for runs out.
create function stripe.they_stop(p_yard text) returns void language sql as $$
  select stripe.happens(p_yard, jsonb_build_object('cancel_at', stripe.item(p_yard) -> 'current_period_end')) $$;
create function stripe.it_ends(p_yard text) returns void language sql as $$
  select stripe.happens(p_yard, jsonb_build_object('status', 'canceled', 'ended_at', stripe.seconds(stripe.today()))) $$;

create function stripe.answer(p_method text, p_path text, f jsonb) returns jsonb language plpgsql as $$
declare
  v_kind text := split_part(p_path, '/', 1);
  v_id text := split_part(p_path, '/', 2);
  t jsonb;
begin
  case
    when p_method = 'GET' and p_path in ('prices', 'billing_portal/configurations', 'subscriptions') then
      return jsonb_build_object('has_more', false, 'data', coalesce((
        select jsonb_agg(data order by made desc) from stripe.things
          where kind = p_path and (data ->> 'livemode')::boolean = (current_setting('tests.stripe_key', true) like 'sk_live_%')
            and (p_path <> 'prices' or data ->> 'lookup_key' = f ->> 'lookup_keys[0]')), '[]'));
    when p_path = 'prices' then
      return stripe.make('prices', 'price_', f);
    when p_path = 'billing_portal/configurations' then
      return stripe.make(p_path, 'bpc_', jsonb_build_object('metadata', jsonb_build_object('made_by', f ->> 'metadata[made_by]')));
    when p_path = 'billing_portal/sessions' then
      t := stripe.make(p_path, 'bps_', jsonb_build_object('fields', f));
      return stripe.change(t ->> 'id', jsonb_build_object('url', 'https://billing.stripe.com/p/session/' || (t ->> 'id')));
    when p_path = 'checkout/sessions' then
      t := stripe.make('session', 'cs_', jsonb_build_object('status', 'open', 'fields', f));
      return stripe.change(t ->> 'id', jsonb_build_object('url', 'https://checkout.stripe.com/c/pay/' || (t ->> 'id')));
    else null;
  end case;

  if v_kind = 'checkout' then v_id := split_part(p_path, '/', 3); end if;
  select data into t from stripe.things where id = v_id;
  if t is null then
    return jsonb_build_object('error', jsonb_build_object('code', 'resource_missing', 'message', 'No such thing: ' || v_id));
  elsif v_kind = 'invoices' then
    update stripe.things set data = jsonb_set(data, '{latest_invoice,auto_advance}', (f ->> 'auto_advance')::jsonb)
      where data -> 'latest_invoice' ->> 'id' = v_id;
    return t;
  elsif p_path like '%/expire' then
    if t ->> 'status' <> 'open' then
      return '{"error": {"message": "Only Checkout Sessions with a status in [\"open\"] can be expired."}}';
    end if;
    return stripe.change(v_id, '{"status": "expired"}');
  elsif p_method = 'POST' then -- a change to a subscription
    if f ? 'cancel_at_period_end' then
      t := stripe.change(v_id, jsonb_build_object('cancel_at',
        case when f ->> 'cancel_at_period_end' = 'true' then t -> 'items' -> 'data' -> 0 -> 'current_period_end' end));
    end if;
    if f ? 'metadata[closing]' then
      t := stripe.change(v_id, jsonb_build_object('metadata',
        (t -> 'metadata') - 'closing' || jsonb_strip_nulls(jsonb_build_object('closing', nullif(f ->> 'metadata[closing]', '')))));
    end if;
    if f ? 'items[0][price]' then
      -- Stripe would do both of these, and neither is ever wanted.
      if f ->> 'items[0][id]' is distinct from t -> 'items' -> 'data' -> 0 ->> 'id' then
        raise exception 'That adds a second price to the first';
      elsif f ->> 'proration_behavior' is distinct from 'none' then
        raise exception 'That charges for part of a month';
      end if;
      t := stripe.change(v_id, jsonb_build_object('items', jsonb_build_object('data', jsonb_build_array(
        t -> 'items' -> 'data' -> 0 || stripe.price(f ->> 'items[0][price]')))));
    end if;
    if f ? 'trial_end' then
      t := stripe.change(v_id, jsonb_build_object('status', 'trialing', 'trial_end', (f ->> 'trial_end')::bigint,
        'items', stripe.month((f ->> 'trial_end')::bigint, t -> 'items' -> 'data' -> 0),
        'latest_invoice', '{"status": "paid", "amount_paid": 0}'::jsonb));
    end if;
  end if;
  return t;
end $$;

create function extensions.http(request extensions.http_request) returns extensions.http_response
language plpgsql security definer set search_path = stripe as $$
declare
  v_path text;
  v_query text;
  f jsonb;
  a jsonb;
begin
  if request.uri like 'https://app.loops.so/%' then return loops.answer(request); end if; -- see loops.sql
  if request.uri not like 'https://api.stripe.com/v1/%' then raise exception 'Nobody’s at %', request.uri; end if;
  if not exists (select 1 from unnest(request.headers) h
                  where h.field = 'Authorization' and h.value = 'Bearer ' || current_setting('tests.stripe_key')) then
    return (401, 'application/json', null, '{"error": {"message": "Invalid API Key provided"}}')::extensions.http_response;
  end if;
  v_path := split_part(substr(request.uri, 27), '?', 1);
  v_query := coalesce(request.content, split_part(request.uri, '?', 2));
  select coalesce(jsonb_object_agg(stripe.read(split_part(x, '=', 1)), stripe.read(split_part(x, '=', 2))), '{}') into f
    from unnest(string_to_array(nullif(v_query, ''), '&')) x;
  insert into stripe.asked (what, fields) values (request.method || ' ' || v_path, f);
  -- A test can have it be down.
  if current_setting('tests.stripe_down', true) = 'yes' then raise exception 'Operation timed out after 10000 milliseconds'; end if;
  a := stripe.answer(request.method, v_path, f);
  return (case when a -> 'error' ->> 'code' = 'resource_missing' then 404 when a ? 'error' then 400 else 200 end,
    'application/json', null, a::text)::extensions.http_response;
end $$;
