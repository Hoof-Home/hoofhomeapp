-- Welcome emails: tells Loops (loops.so) when somebody joins Hoof & Home, so that it sends them the right one. The emails are
-- written in Loops, where each is waiting for one of these:
--
--   yardOwnerSignedUp    somebody has set up a yard
--   horseOwnerSignedUp   a horse owner has joined one
--   staffJoined          somebody has joined one as staff
--
-- Loops is given their email address, their first name, the yard's name, which of the three they are (their "user group" there,
-- for writing to only some of them), and an ID for their account, which is how it's asked to delete them if they delete that.
-- Nobody's sent the same email twice, however many yards they join.
--
-- Running this sends nothing: everyone already in a yard counts as welcomed. Nor is Loops told anything until it's connected:
--
--   1. In Loops, with the Hoof & Home team showing, make an API key (Settings › API).
--   2. In Supabase, open the Vault and add it as a new secret, with the name loops_api_key.
--   3. Run this file. It ends by saying whether that worked.
--
-- Keep that key to yourself: it doesn't belong in this file, the app, an email or a chat. Deleting the secret stops the emails.
--
-- Run this after 20261216000000_hoof_and_home.sql. Running it twice does no harm.

do $$
begin
  if to_regclass('public.memberships') is null then
    raise exception 'Run the earlier files in this folder first, in date order: this one needs 20261216000000_hoof_and_home.sql.';
  end if;
end;
$$;

-- Lets the database tell another service something without waiting for the answer. It goes once the change it's about has been
-- saved, so nobody's welcomed to a yard they didn't quite join.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and not exists (select 1 from pg_extension where extname = 'pg_net') then
    create extension pg_net with schema extensions;
  end if;
end;
$$;

-- Who has been welcomed, and as what. The app can't read this. request_id finds what Loops said in net._http_response, which
-- keeps it for a few hours. It's empty for people who were here first, as Loops was never told about them.
create table if not exists public.welcome_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('yard', 'staff', 'owner')),
  request_id bigint,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
alter table public.welcome_events enable row level security;
revoke all on public.welcome_events from public, anon, authenticated;

-- The key, if there is one, without any space that was copied along with it.
create or replace function public.hh_loops_key() returns text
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
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into k using 'loops_api_key';
  return nullif(regexp_replace(k, '\s', '', 'g'), '');
end;
$$;

-- Tells Loops something. If it's given p_once, Loops ignores a second one that has the same.
create or replace function public.hh_loops(p_path text, p_body jsonb, p_once text default null) returns bigint
language plpgsql
security definer
set search_path = public
as $$
begin
  return net.http_post(
    url := 'https://app.loops.so/api/v1/' || p_path,
    body := p_body,
    headers := jsonb_strip_nulls(jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || public.hh_loops_key(),
      'Idempotency-Key', p_once)),
    timeout_milliseconds := 10000);
end;
$$;

-- Somebody has joined a yard.
create or replace function public.hh_send_welcome() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_first text;
  v_yard text;
  v_group text;
  v_request bigint;
begin
  if public.hh_loops_key() is null then
    return null;
  end if;
  -- Only an address they've shown to be theirs.
  select email, split_part(btrim(raw_user_meta_data ->> 'name'), ' ', 1) into v_email, v_first
    from auth.users where id = new.user_id and email_confirmed_at is not null;
  if coalesce(v_email, '') = '' then
    return null;
  end if;
  insert into public.welcome_events (user_id, role) values (new.user_id, new.role) on conflict do nothing;
  if not found then
    return null; -- they've had this one
  end if;

  select btrim(settings ->> 'name') into v_yard from public.yards where id = new.yard_id;
  -- Somebody who runs a yard is still a yard owner when they join another.
  v_group := case
    when exists (select 1 from public.memberships where user_id = new.user_id and role = 'yard') then 'Yard owner'
    when new.role = 'staff' then 'Staff'
    else 'Horse owner' end;
  -- A name that's empty is left out, and the email says "there" or "your yard" instead.
  v_request := public.hh_loops('events/send', jsonb_strip_nulls(jsonb_build_object(
    'eventName', case new.role when 'yard' then 'yardOwnerSignedUp' when 'staff' then 'staffJoined' else 'horseOwnerSignedUp' end,
    'email', v_email,
    'userId', new.user_id,
    'firstName', nullif(v_first, ''),
    'yardName', nullif(v_yard, ''),
    'userGroup', v_group)), new.user_id || ':' || new.role);
  update public.welcome_events set request_id = v_request where user_id = new.user_id and role = new.role;
  return null;
exception when others then
  -- Joining matters more than the email.
  raise warning 'Couldn’t ask for a welcome email. %', sqlerrm;
  return null;
end;
$$;

-- Somebody has deleted their account, so Loops is asked to delete them as well.
create or replace function public.hh_forget_welcome() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.hh_loops_key() is not null then
    perform public.hh_loops('contacts/delete', jsonb_build_object('userId', g.user_id))
      from (select distinct user_id from gone where request_id is not null) g
      where not exists (select 1 from auth.users u where u.id = g.user_id);
  end if;
  return null;
exception when others then
  raise warning 'Couldn’t ask Loops to delete somebody. %', sqlerrm;
  return null;
end;
$$;

-- Everyone in a yard already counts as welcomed. That's only the first time this is run: later on it would take in anybody who
-- joined while there was no key.
do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.memberships'::regclass and tgname = 'memberships_send_welcome') then
    insert into public.welcome_events (user_id, role) select distinct user_id, role from public.memberships on conflict do nothing;
  end if;
end;
$$;

create or replace trigger memberships_send_welcome
  after insert on public.memberships
  for each row execute function public.hh_send_welcome();

create or replace trigger welcome_events_forget
  after delete on public.welcome_events
  referencing old table as gone
  for each statement execute function public.hh_forget_welcome();

-- Whether it's all connected, in a sentence. To ask again: select public.hh_welcome_emails();
create or replace function public.hh_welcome_emails() returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_status integer;
  v_team text;
begin
  if to_regnamespace('net') is null then
    return 'Not yet: turn on pg_net in Supabase (Database › Extensions), then run this again.';
  elsif public.hh_loops_key() is null then
    return 'Nearly there: add your key from Loops to the Vault, with the name loops_api_key. Then run this again, to check it.';
  end if;
  begin
    perform http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
    select r.status, case when r.status = 200 then r.content::jsonb ->> 'teamName' end into v_status, v_team from http((
      'GET',
      'https://app.loops.so/api/v1/api-key',
      array[http_header('Authorization', 'Bearer ' || public.hh_loops_key())],
      null,
      null
    )::http_request) r;
  exception when others then
    v_status := null; -- it couldn't be asked
  end;
  return case
    -- Somebody with more than one team in Loops can easily make the key in the wrong one, which would be sent our people.
    when v_status = 200 and v_team not ilike '%hoof%' then 'Not yet: that key is for the “' || v_team || '” team in Loops. '
      || 'Switch to Hoof & Home there (top left), make a key, put it in the Vault in place of this one, then run this again.'
    when v_status = 200 then 'Ready: anyone who joins a yard from now on is sent a welcome email.'
    when v_status in (400, 401, 403) then 'Not yet: Loops says that isn’t one of its keys. Make a new one in Loops (Settings › API), '
      || 'put it in the Vault in place of this one, then run this again.'
    else 'It should be ready, but Loops couldn’t be asked if the key is right. Run this again in a few minutes, to check.'
  end;
end;
$$;

revoke execute on function
  public.hh_loops_key(), public.hh_loops(text, jsonb, text), public.hh_send_welcome(), public.hh_forget_welcome(),
  public.hh_welcome_emails()
  from public, anon, authenticated;

select public.hh_welcome_emails() as "Welcome emails";
