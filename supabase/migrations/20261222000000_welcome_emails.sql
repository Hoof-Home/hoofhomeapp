-- Welcome emails: tells Loops (loops.so) when someone joins Hoof & Home, so it can send the right welcome email.
--
-- When someone becomes a yard owner, a horse owner or staff at a yard, the database sends Loops one event with their
-- email address, first name and the yard's name:
--
--   yard owner    yardOwnerSignedUp
--   horse owner   horseOwnerSignedUp
--   staff         staffJoined
--
-- Each person gets each event once. Anyone already in a yard when this is run is counted as welcomed, so only people
-- who join from now on get an email.
--
-- It does nothing until the Loops API key is saved in the Vault (Database › Vault) under the name loops_api_key. Never
-- put the key in this file or in the app. A problem with Loops never stops anyone joining a yard.

-- Lets the database make web requests. The request goes off in the background, after the person has joined.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end;
$$;

-- Who has been welcomed as what. request_id finds Loops' answer in net._http_response (kept for a few hours); it's
-- empty for people who were here before this was set up.
create table if not exists public.welcome_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('yard', 'staff', 'owner')),
  request_id bigint,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- No policies: the app can't read or change this list.
alter table public.welcome_events enable row level security;
revoke all on public.welcome_events from public, anon, authenticated;

create or replace function public.hh_send_welcome()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_email text;
  v_confirmed timestamptz;
  v_first text;
  v_yard text;
  v_request bigint;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'loops_api_key';
  if coalesce(trim(v_key), '') = '' then
    return null;
  end if;

  -- Only addresses their owner has confirmed.
  select email, email_confirmed_at, split_part(trim(raw_user_meta_data ->> 'name'), ' ', 1)
    into v_email, v_confirmed, v_first
    from auth.users where id = new.user_id;
  if coalesce(v_email, '') = '' or v_confirmed is null then
    return null;
  end if;

  insert into public.welcome_events (user_id, role) values (new.user_id, new.role) on conflict do nothing;
  if not found then
    return null; -- already welcomed
  end if;

  select settings ->> 'name' into v_yard from public.yards where id = new.yard_id;

  -- Empty names are left out, so the email uses its fallback wording ("there", "your yard").
  v_request := net.http_post(
    url := 'https://app.loops.so/api/v1/events/send',
    body := jsonb_strip_nulls(jsonb_build_object(
      'email', v_email,
      'eventName', case new.role
        when 'yard' then 'yardOwnerSignedUp'
        when 'staff' then 'staffJoined'
        else 'horseOwnerSignedUp' end,
      'firstName', nullif(v_first, ''),
      'yardName', nullif(trim(v_yard), ''))),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || trim(v_key),
      'Idempotency-Key', new.user_id::text || ':' || new.role),
    timeout_milliseconds := 10000);
  update public.welcome_events set request_id = v_request where user_id = new.user_id and role = new.role;
  return null;
exception when others then
  -- Joining a yard matters more than the email.
  raise warning 'Welcome email not requested: %', sqlerrm;
  return null;
end;
$$;

revoke execute on function public.hh_send_welcome() from public, anon, authenticated;

-- Everyone already here counts as welcomed. Only when the trigger isn't there yet, so running this again later doesn't
-- mark people who joined in between.
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'memberships_send_welcome' and tgrelid = 'public.memberships'::regclass) then
    insert into public.welcome_events (user_id, role)
      select distinct user_id, role from public.memberships
      on conflict do nothing;
  end if;
end;
$$;

create or replace trigger memberships_send_welcome
  after insert on public.memberships
  for each row execute function public.hh_send_welcome();
