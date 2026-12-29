-- Keeps the admin page (/admin in the app) quick when there are hundreds of yards.
--
-- For every login, the page looks up the person's name and phone, whichever yard they're in. Records were only indexed
-- by yard, so each look-up went through every record in every yard. With 400 yards that took up to 10 seconds, and by
-- default Supabase stops a signed-in request after 8. This index lists just the people, by id, so each look-up goes
-- straight to the right ones.
--
-- It only changes the speed: the page itself, who can open it and every privacy rule are untouched. It's safe to run
-- at any time, and running it twice does no harm.

create index if not exists records_people_by_id on public.records (id) where kind = 'users';
