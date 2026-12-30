-- A stand-in for Loops, which sends the welcome emails, and for the part of Supabase it's told things with: the "pg_net"
-- add-on, which keeps a list of what's to be said and says it once the change has been saved. Here it only keeps the list.
--
-- A test puts a key in the Vault (see stripe.sql) by setting tests.loops_key. Loops knows two: 'loops-tests' is Hoof & Home's,
-- and 'loops-other' somebody else's. With none, it's told nothing, which is how things are for every test that isn't about this.
create schema net;
create table net.http_request_queue (id bigserial, method text, url text, headers jsonb, body bytea, timeout_milliseconds integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
  headers jsonb default '{"Content-Type": "application/json"}', timeout_milliseconds integer default 5000) returns bigint
language sql as $$
  insert into net.http_request_queue (method, url, headers, body, timeout_milliseconds)
    values ('POST', $1, $4, convert_to($2::text, 'UTF8'), $5) returning id $$;

create schema loops;
create function loops.answer(request extensions.http_request) returns extensions.http_response language plpgsql as $$
declare
  v_key text := (select substr(h.value, 8) from unnest(request.headers) h where h.field = 'Authorization');
begin
  if request.uri <> 'https://app.loops.so/api/v1/api-key' then raise exception 'Loops isn’t asked for %', request.uri; end if;
  -- A test can have it be down.
  if current_setting('tests.loops_down', true) = 'yes' then raise exception 'Operation timed out after 10000 milliseconds'; end if;
  return case v_key
    when 'loops-tests' then (200, 'application/json', null, '{"success": true, "teamName": "Hoof & Home"}')::extensions.http_response
    when 'loops-other' then (200, 'application/json', null, '{"success": true, "teamName": "Trot On"}')::extensions.http_response
    else (401, 'application/json', null, '{"success": false, "message": "Invalid API key"}')::extensions.http_response end;
end $$;
