-- Horse owners paying a yard's invoices by card, through Stripe Connect. Each yard has a Stripe account of its own, which the
-- money goes straight into. Stripe takes its own fee from the yard. Hoof & Home keeps 1% of each payment as well, but nothing
-- from a yard that's free for good.
--
-- Running this file changes nothing that anyone can see. It's all for trying out so far, with Stripe's test keys and pretend
-- cards, so only yards that belong to a Hoof & Home admin have it: see hh_cards_open(). The rest of it is in
-- supabase/functions, which asks Stripe for things and hears from it. The README says how to set that up.
--
-- What yards pay Hoof & Home each month has nothing to do with this: that's 20270101000000_yard_plans.sql.
--
-- Run this after the earlier files in this folder. Running it twice does no harm.

do $$
begin
  if to_regprocedure('public.hh_today()') is null then
    raise exception 'Run the earlier files in this folder first, in date order: this one needs 20270101000000_yard_plans.sql.';
  end if;
end;
$$;

-- Hoof & Home's share of a payment to a yard, in pence, to the nearest penny. Yards that are free for good pay none.
create or replace function public.hh_card_fee(p_yard text, p_pence integer) returns integer
language sql stable set search_path = ''
as $$ select case when public.hh_free_for_good(p_yard) then 0 else round(p_pence * 0.01)::integer end $$;

-- The least that can be paid by card, in pence, as Stripe's own fee would take most of anything smaller.
create or replace function public.hh_card_least() returns integer
language sql immutable set search_path = ''
as $$ select 100 $$;

-- ---------------------------------------------------------------------------------------------------------------
-- What's kept. The app can't read any of it: card_status() says what each person may know.
-- ---------------------------------------------------------------------------------------------------------------

-- Each yard's own account with Stripe, and how it stood when Stripe was last heard from.
create table if not exists public.card_accounts (
  yard_id text primary key references public.yards (id) on delete cascade,
  account_id text not null unique,
  ready boolean not null default false, -- its card_payments capability is active, which is all that says it can be paid
  due boolean not null default false, -- Stripe is waiting for the yard to tell it something
  payout_failed text, -- the last payout to its bank that didn't arrive, so that it's told once
  created_at timestamptz not null default now(),
  checked_at timestamptz
);

-- Each time somebody goes to pay an invoice.
--   making: the payment page has been asked for. open: they have it. paid: the money's in.
--   failed: the bank turned it down in the end. over: the page ran out, or was closed because the amount changed.
create table if not exists public.card_payments (
  id uuid primary key default gen_random_uuid(),
  yard_id text not null references public.yards (id) on delete cascade,
  invoice_id text not null,
  owner_id text not null,
  account_id text not null,
  amount integer not null check (amount > 0), -- in pence
  fee integer not null check (fee >= 0 and fee < amount),
  app text not null, -- the address of the app to come back to
  state text not null default 'making' check (state in ('making', 'open', 'paid', 'failed', 'over')),
  session_id text unique,
  intent_id text unique,
  refunded integer not null default 0,
  dispute_id text,
  created_at timestamptz not null default now()
);
-- One at a time for an invoice, so nobody can pay it twice from two phones.
create unique index if not exists card_payments_one_at_a_time on public.card_payments (yard_id, invoice_id)
  where state in ('making', 'open');

-- What Stripe has told us and has been dealt with. It can say the same thing more than once.
create table if not exists public.card_events (
  id text primary key,
  type text not null,
  at timestamptz not null default now()
);

alter table public.card_accounts enable row level security;
alter table public.card_payments enable row level security;
alter table public.card_events enable row level security;
revoke all on public.card_accounts, public.card_payments, public.card_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Who has it
-- ---------------------------------------------------------------------------------------------------------------

-- Whether a yard can take cards at all. While it's being tried out that's only an admin's, so no real horse owner is ever
-- shown a page that takes pretend money.
create or replace function public.hh_cards_open(p_yard text) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m join public.app_admins a on a.user_id = m.user_id
    where m.yard_id = p_yard and m.role = 'yard')
    and exists (select 1 from public.yards where id = p_yard and settings -> 'closing' ->> 'deleteOn' is null);
$$;

-- What the app may know. Horse owners: whether they can pay by card. The yard owner: how setting it up is going, too.
create or replace function public.card_status(p_yard text) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r text := public.my_role(p_yard);
  a public.card_accounts;
begin
  if r is null or r = 'staff' or not public.hh_cards_open(p_yard) then
    return '{"on": false}';
  end if;
  select * into a from public.card_accounts where yard_id = p_yard;
  return jsonb_build_object('on', true, 'ready', coalesce(a.ready, false))
    || case when r = 'yard' then jsonb_build_object('started', a.yard_id is not null, 'due', coalesce(a.due, false),
      'free', public.hh_free_for_good(p_yard)) else '{}' end;
end;
$$;

-- A payment that came through Stripe is Stripe's to say, so nobody can make one up, change it or take it off in the app:
-- the invoice would look unpaid, and be paid again.
create or replace function public.records_keep_card_payments() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.hh_trusted() and (
       (tg_op <> 'INSERT' and old.kind = 'payments' and old.data ? 'stripe'
         and (tg_op = 'DELETE' or new.data is distinct from old.data))
    or (tg_op <> 'DELETE' and new.kind = 'payments' and new.data ? 'stripe'
         and (tg_op = 'INSERT' or not old.data ? 'stripe'))) then
    raise exception 'Card payments can only be changed in Stripe. To give the money back, refund it there.' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists records_keep_card_payments on public.records;
create trigger records_keep_card_payments
  before insert or update or delete on public.records
  for each row execute function public.records_keep_card_payments();

-- ---------------------------------------------------------------------------------------------------------------
-- For supabase/functions only. The person is always the one whose sign-in it has checked.
-- ---------------------------------------------------------------------------------------------------------------

-- Tells everyone who runs a yard something.
create or replace function public.hh_tell_yard(p_yard text, p_key text, p_title text, p_body text, p_href text) returns void
language sql
security definer
set search_path = public
as $$
  select public.hh_notify(p_yard, m.user_id::text, 'payment', p_key || ':' || m.user_id, p_title, p_body, p_href)
    from public.memberships m where m.yard_id = p_yard and m.role = 'yard';
$$;

-- What's needed to set a yard up with Stripe, or why it can't be. Only for its owner.
create or replace function public.card_yard(p_user text, p_yard text) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.memberships
                  where yard_id = p_yard and user_id = public.hh_uuid(p_user) and role = 'yard') then
    return jsonb_build_object('problem', 'Only the yard owner can do that.');
  elsif not public.hh_cards_open(p_yard) then
    return jsonb_build_object('problem', 'Card payments aren’t open yet.');
  end if;
  return (select jsonb_build_object('name', coalesce(y.settings ->> 'name', 'Livery yard'), 'account', a.account_id)
            from public.yards y left join public.card_accounts a on a.yard_id = y.id where y.id = p_yard);
end;
$$;

-- Keeps the account Stripe has made for a yard. Gives back the one it has, if two were being made at once.
create or replace function public.card_account_made(p_yard text, p_account text) returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.card_accounts (yard_id, account_id) values (p_yard, p_account) on conflict (yard_id) do nothing;
  return (select account_id from public.card_accounts where yard_id = p_yard);
end;
$$;

-- Notes how an account stands, and tells the yard when it can take cards, or no longer can.
create or replace function public.card_account_is(p_account text, p_ready boolean, p_due boolean) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.card_accounts;
begin
  select * into a from public.card_accounts where account_id = p_account for update;
  if a.yard_id is null then
    return; -- not one of ours
  end if;
  update public.card_accounts set ready = p_ready, due = p_due, checked_at = now() where yard_id = a.yard_id;
  if p_ready and not a.ready then
    perform public.hh_tell_yard(a.yard_id, 'cards:ready:' || now(), 'You can take card payments',
      'Your horse owners can now pay their invoices by card, in the app.', '/yard-settings?tab=Payments');
  elsif a.ready and not p_ready then
    perform public.hh_tell_yard(a.yard_id, 'cards:stopped:' || now(), 'Card payments have stopped',
      'Stripe needs something from you before your horse owners can pay by card again.', '/yard-settings?tab=Payments');
  elsif p_due and not a.due and a.ready then
    perform public.hh_tell_yard(a.yard_id, 'cards:due:' || now(), 'Stripe needs a few more details',
      'Add them soon, so that your card payments don’t stop.', '/yard-settings?tab=Payments');
  end if;
end;
$$;

-- What's left to pay on an invoice, in pence, from what the yard has put down. Null if there's no such invoice to pay.
create or replace function public.hh_owed(p_yard text, p_invoice text) returns integer
language sql
stable
security definer
set search_path = public
as $$
  select (round((select coalesce(sum((l ->> 'qty')::numeric * (l ->> 'unitPrice')::numeric), 0)
                   from jsonb_array_elements(i.data -> 'lines') l) * 100)
        - round((select coalesce(sum((p.data ->> 'amount')::numeric), 0) from public.records p
                  where p.yard_id = p_yard and p.kind = 'payments' and p.data ->> 'invoiceId' = p_invoice) * 100))::integer
    from public.records i
    where i.yard_id = p_yard and i.kind = 'invoices' and i.id = p_invoice and i.data ->> 'status' = 'Sent';
$$;

-- Somebody goes to pay an invoice. Gives back the payment to make a page for, or the one that's already going on; `owed` is
-- what's left to pay now, which may have changed since that one was started.
create or replace function public.card_payment_begin(p_user text, p_yard text, p_invoice text, p_app text) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.card_accounts;
  c public.card_payments;
  v_owed integer;
  v_number text;
begin
  -- Held until this is done, so that two phones take turns.
  select data ->> 'number' into v_number from public.records
    where yard_id = p_yard and kind = 'invoices' and id = p_invoice and owner_id = p_user and data ->> 'status' = 'Sent'
    for update;
  if v_number is null or not exists (select 1 from public.memberships
                                      where yard_id = p_yard and user_id = public.hh_uuid(p_user)) then
    return jsonb_build_object('problem', 'That invoice isn’t here to pay.');
  end if;
  select * into a from public.card_accounts where yard_id = p_yard;
  if a.yard_id is null or not public.hh_cards_open(p_yard) then
    return jsonb_build_object('problem', 'This yard doesn’t take cards yet.');
  end if;

  v_owed := public.hh_owed(p_yard, p_invoice);

  -- If its page never came back from Stripe, nobody has the address of it.
  update public.card_payments set state = 'over'
    where yard_id = p_yard and invoice_id = p_invoice and state = 'making' and created_at < now() - interval '5 minutes';
  select * into c from public.card_payments
    where yard_id = p_yard and invoice_id = p_invoice and state in ('making', 'open');
  if c.id is null then
    if v_owed <= 0 then
      return jsonb_build_object('problem', 'That invoice is paid already.');
    elsif v_owed < public.hh_card_least() then
      return jsonb_build_object('problem', 'That’s too little to pay by card. Pay it by bank transfer instead.');
    end if;
    insert into public.card_payments (yard_id, invoice_id, owner_id, account_id, amount, fee, app)
      values (p_yard, p_invoice, p_user, a.account_id, v_owed, public.hh_card_fee(p_yard, v_owed), p_app)
      returning * into c;
  end if;
  return jsonb_build_object('id', c.id, 'account', c.account_id, 'amount', c.amount, 'fee', c.fee, 'app', c.app,
    'session', c.session_id, 'invoice', c.invoice_id, 'number', v_number, 'owed', v_owed,
    'yard', (select settings ->> 'name' from public.yards where id = p_yard));
end;
$$;

-- Its page has been made.
create or replace function public.card_payment_open(p_payment text, p_session text) returns void
language sql
security definer
set search_path = public
as $$
  update public.card_payments set state = 'open', session_id = p_session
    where id = public.hh_uuid(p_payment) and state = 'making';
$$;

-- It has come to nothing: the page is over, or the bank turned it down after the page was finished with.
create or replace function public.card_payment_ended(p_payment text, p_failed boolean) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.card_payments;
begin
  update public.card_payments set state = case when p_failed then 'failed' else 'over' end
    where id = public.hh_uuid(p_payment) and state in ('making', 'open') returning * into c;
  if p_failed and c.id is not null then
    perform public.hh_notify(c.yard_id, c.owner_id, 'payment', 'card-failed:' || c.id, 'Your payment didn’t go through',
      'Your bank turned down ' || public.hh_money(c.amount) || '. No money has been taken, so please try again.', '/invoice/' || c.invoice_id);
  end if;
end;
$$;

create or replace function public.hh_money(p_pence integer) returns text
language sql immutable set search_path = ''
as $$ select '£' || to_char(p_pence / 100.0, 'FM999,999,990.00') $$;

-- What Stripe says about a payment now: how much has been paid, and how much of that has been given back since. It can be told
-- the same thing any number of times, in any order. The account has to be the one it was paid to: what a yard writes on
-- payments of its own, in its own account, says nothing about anyone else's.
create or replace function public.card_payment_is(p_payment text, p_account text, p_intent text, p_received integer, p_refunded integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.card_payments;
  was text := coalesce(current_setting('hh.trusted', true), '');
  v_number text;
  v_owner text;
  v_left integer;
  v_back integer;
begin
  select * into c from public.card_payments where id = public.hh_uuid(p_payment) and account_id = p_account for update;
  if c.id is null or coalesce(c.intent_id, p_intent) <> p_intent or p_received <> c.amount then
    return false;
  end if;
  select data ->> 'number' into v_number from public.records
    where yard_id = c.yard_id and kind = 'invoices' and id = c.invoice_id for update;
  v_number := coalesce(v_number, 'an invoice');
  select data ->> 'name' into v_owner from public.records where yard_id = c.yard_id and kind = 'users' and id = c.owner_id;
  v_owner := coalesce(v_owner, 'An owner');
  perform set_config('hh.trusted', 'on', true);

  if c.state <> 'paid' then
    update public.card_payments set state = 'paid', intent_id = p_intent where id = c.id;
    insert into public.records (yard_id, kind, id, data) values (c.yard_id, 'payments', 'pay_' || c.id, jsonb_build_object(
      'ownerId', c.owner_id, 'amount', c.amount / 100.0, 'date', to_char(public.hh_today(), 'YYYY-MM-DD'),
      'method', 'Card', 'invoiceId', c.invoice_id, 'stripe', p_intent));
    update public.records set data = data - 'paidClaim'
      where yard_id = c.yard_id and kind = 'invoices' and id = c.invoice_id and data ? 'paidClaim';
    v_left := greatest(coalesce(public.hh_owed(c.yard_id, c.invoice_id), 0), 0);
    perform public.hh_tell_yard(c.yard_id, 'pay:card:' || c.id, v_owner || ' paid ' || v_number,
      public.hh_money(c.amount) || ' by card. It’s been recorded against their account.', '/invoice/' || c.invoice_id);
    perform public.hh_notify(c.yard_id, c.owner_id, 'payment', 'paid:pay_' || c.id, 'Payment received, thank you',
      (select settings ->> 'name' from public.yards where id = c.yard_id) || ' has your ' || public.hh_money(c.amount) || ' for ' || v_number || '. '
        || case when v_left > 0 then 'There’s ' || public.hh_money(v_left) || ' left to pay.' else 'It’s all paid.' end,
      '/invoice/' || c.invoice_id);
  end if;

  v_back := least(p_refunded, c.amount) - c.refunded;
  if v_back > 0 then
    update public.card_payments set refunded = c.refunded + v_back where id = c.id;
    insert into public.records (yard_id, kind, id, data) values (c.yard_id, 'payments',
      'pay_' || c.id || '_' || (c.refunded + v_back), jsonb_build_object(
      'ownerId', c.owner_id, 'amount', -v_back / 100.0, 'date', to_char(public.hh_today(), 'YYYY-MM-DD'),
      'method', 'Card refund', 'invoiceId', c.invoice_id, 'stripe', p_intent));
    perform public.hh_tell_yard(c.yard_id, 'refund:' || c.id || ':' || (c.refunded + v_back),
      public.hh_money(v_back) || ' refunded to ' || v_owner,
      v_number || ' has that much left to pay again. If they don’t owe it, take it off the invoice.', '/invoice/' || c.invoice_id);
    perform public.hh_notify(c.yard_id, c.owner_id, 'payment', 'refund:' || c.id || ':' || (c.refunded + v_back),
      'You’ve been refunded ' || public.hh_money(v_back),
      'It’s for ' || v_number || ', and goes back to your card in 5 to 10 days.', '/invoice/' || c.invoice_id);
  end if;
  perform set_config('hh.trusted', was, true);
  return true;
end;
$$;

-- Somebody has asked their bank for their money back. Stripe takes it from the yard while the bank decides, so it isn't taken
-- off the invoice, but the yard has to answer in time.
create or replace function public.card_payment_disputed(p_payment text, p_account text, p_dispute text, p_amount integer, p_by date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.card_payments;
begin
  select * into c from public.card_payments where id = public.hh_uuid(p_payment) and account_id = p_account for update;
  if c.id is null or c.dispute_id = p_dispute then
    return;
  end if;
  update public.card_payments set dispute_id = p_dispute where id = c.id;
  perform public.hh_tell_yard(c.yard_id, 'dispute:' || p_dispute, 'A card payment is being disputed',
    coalesce((select data ->> 'name' from public.records where yard_id = c.yard_id and kind = 'users' and id = c.owner_id), 'An owner')
      || '’s bank has asked for ' || public.hh_money(p_amount) || ' back, and Stripe has taken it from your balance for now. '
      || 'Answer in your Stripe Dashboard' || coalesce(' by ' || to_char(p_by, 'FMDD FMMonth'), '') || ' to keep it.',
    '/invoice/' || c.invoice_id);
end;
$$;

-- Stripe couldn't pay a yard's money into its bank.
create or replace function public.card_payout_failed(p_account text, p_payout text, p_amount integer) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yard text;
begin
  update public.card_accounts set payout_failed = p_payout
    where account_id = p_account and payout_failed is distinct from p_payout returning yard_id into v_yard;
  if v_yard is not null then
    perform public.hh_tell_yard(v_yard, 'payout:' || p_payout, public.hh_money(p_amount) || ' couldn’t reach your bank',
      'It’s safe in your Stripe balance. Check your bank details in your Stripe Dashboard.', '/yard-settings?tab=Payments');
  end if;
end;
$$;

-- Whether something Stripe says has been dealt with already, and noting that it has.
create or replace function public.card_event_seen(p_event text) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.card_events where id = p_event) $$;
create or replace function public.card_event_done(p_event text, p_type text) returns void
language sql security definer set search_path = public
as $$ insert into public.card_events (id, type) values (p_event, p_type) on conflict do nothing $$;

revoke execute on function
  public.hh_cards_open(text), public.records_keep_card_payments(), public.hh_tell_yard(text, text, text, text, text),
  public.hh_owed(text, text),
  public.card_yard(text, text), public.card_account_made(text, text), public.card_account_is(text, boolean, boolean),
  public.card_payment_begin(text, text, text, text), public.card_payment_open(text, text),
  public.card_payment_ended(text, boolean), public.card_payment_is(text, text, text, integer, integer),
  public.card_payment_disputed(text, text, text, integer, date), public.card_payout_failed(text, text, integer),
  public.card_event_seen(text), public.card_event_done(text, text)
  from public, anon, authenticated;
grant execute on function
  public.card_yard(text, text), public.card_account_made(text, text), public.card_account_is(text, boolean, boolean),
  public.card_payment_begin(text, text, text, text), public.card_payment_open(text, text),
  public.card_payment_ended(text, boolean), public.card_payment_is(text, text, text, integer, integer),
  public.card_payment_disputed(text, text, text, integer, date), public.card_payout_failed(text, text, integer),
  public.card_event_seen(text), public.card_event_done(text, text)
  to service_role;
revoke execute on function public.card_status(text) from public, anon;
grant execute on function public.card_status(text) to authenticated;
