-- Run after our own migrations: lets a test choose the day (see stripe.sql).
create or replace function public.hh_today() returns date
language sql stable set search_path = '' as $$ select stripe.today() $$;
