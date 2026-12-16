-- Saves the app's changes to a yard's records: each row is updated if it's already there, and added if it's new.
--
-- The app used to save with "insert, or update if it's there" (an upsert). Postgres checks the insert rules first,
-- even when the row exists, so a change only some people may make as an update (a horse owner's own profile, booking
-- a lesson, saying an invoice is paid) was refused. This runs as the signed-in person, so every privacy rule and check
-- in the first migration still applies.

create or replace function public.save_records(p_yard text, p_rows jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  r jsonb;
begin
  for r in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    update public.records
      set data = r -> 'data', pos = (r ->> 'pos')::double precision
      where yard_id = p_yard and kind = r ->> 'kind' and id = r ->> 'id';
    if not found then
      insert into public.records (yard_id, kind, id, data, pos)
        values (p_yard, r ->> 'kind', r ->> 'id', r -> 'data', (r ->> 'pos')::double precision);
    end if;
  end loop;
end;
$$;

revoke execute on function public.save_records(text, jsonb) from public, anon;
grant execute on function public.save_records(text, jsonb) to authenticated;
