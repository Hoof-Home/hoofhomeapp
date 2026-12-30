-- Run after our own migrations: lets a test choose the day (see stripe.sql).
create or replace function public.hh_today() returns date
language sql stable set search_path = '' as $$ select stripe.today() $$;

-- Yards sign up on that day too.
alter table public.yards alter column created_at set default
  case when coalesce(current_setting('tests.today', true), '') = '' then now()
    else (stripe.today() + time '12:00') at time zone 'Europe/London' end;
