-- The Hoof & Home admin page (/admin in the app): who has signed up, every yard and every horse, for the people who
-- run Hoof & Home. Nothing here is reachable unless your login is listed in app_admins.
--
-- To make someone an admin, run this in the SQL Editor with their login email (they must have signed up first):
--
--   insert into public.app_admins (user_id)
--   select id from auth.users where email = 'their login email' on conflict do nothing;
--
-- To remove them: delete from public.app_admins where user_id = (select id from auth.users where email = '...');

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- No policies: the app can't read or change this list. Only the functions below look at it.
alter table public.app_admins enable row level security;
revoke all on public.app_admins from public, anon, authenticated;

create or replace function public.am_i_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

revoke execute on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

-- Everything the admin page shows, in one go. Only names, contact details, yards and counts: never horse health
-- records, messages or invoices.
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_people jsonb;
  v_yards jsonb;
  v_horses jsonb;
  v_totals jsonb;
begin
  if not public.am_i_admin() then
    raise exception 'Only Hoof & Home admins can see this.' using errcode = '42501';
  end if;

  -- Each login, with their name and phone (from any yard they're in) and every yard they belong to.
  select coalesce(jsonb_agg(p order by p ->> 'joined' desc), '[]'::jsonb) into v_people
  from (
    select jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'confirmed', u.email_confirmed_at is not null,
      'joined', u.created_at,
      'lastLogin', u.last_sign_in_at,
      'name', (select r.data ->> 'name' from public.records r
                where r.kind = 'users' and r.id = u.id::text order by r.updated_at desc limit 1),
      'phone', (select r.data ->> 'phone' from public.records r
                 where r.kind = 'users' and r.id = u.id::text order by r.updated_at desc limit 1),
      'yards', coalesce((
        select jsonb_agg(jsonb_build_object('name', coalesce(y.settings ->> 'name', 'Unnamed yard'), 'role', m.role)
                         order by m.created_at)
        from public.memberships m join public.yards y on y.id = m.yard_id
        where m.user_id = u.id), '[]'::jsonb)
    ) as p
    from auth.users u
  ) people;

  select coalesce(jsonb_agg(x order by x ->> 'created' desc), '[]'::jsonb) into v_yards
  from (
    select jsonb_build_object(
      'id', y.id,
      'name', coalesce(y.settings ->> 'name', 'Unnamed yard'),
      'created', y.created_at,
      'deleteOn', y.settings -> 'closing' ->> 'deleteOn',
      'owner', (select coalesce(r.data ->> 'name', u.email) from public.memberships m
                  join auth.users u on u.id = m.user_id
                  left join public.records r on r.kind = 'users' and r.yard_id = y.id and r.id = m.user_id::text
                 where m.yard_id = y.id and m.role = 'yard' order by m.created_at limit 1),
      'horseOwners', (select count(*) from public.memberships m where m.yard_id = y.id and m.role = 'owner'),
      'staff', (select count(*) from public.memberships m where m.yard_id = y.id and m.role = 'staff'),
      'horses', (select count(*) from public.records r where r.yard_id = y.id and r.kind = 'horses')
    ) as x
    from public.yards y
  ) yards;

  select coalesce(jsonb_agg(x order by x ->> 'yard', x ->> 'name'), '[]'::jsonb) into v_horses
  from (
    select jsonb_build_object(
      'id', h.yard_id || '/' || h.id,
      'name', h.data ->> 'name',
      'yard', coalesce(y.settings ->> 'name', 'Unnamed yard'),
      'owner', o.data ->> 'name'
    ) as x
    from public.records h
    join public.yards y on y.id = h.yard_id
    left join public.records o on o.kind = 'users' and o.yard_id = h.yard_id and o.id = h.data ->> 'ownerId'
    where h.kind = 'horses'
  ) horses;

  select jsonb_build_object(
    'people', (select count(*) from auth.users),
    'newThisWeek', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'yards', (select count(*) from public.yards),
    'horses', (select count(*) from public.records where kind = 'horses')
  ) into v_totals;

  return jsonb_build_object('totals', v_totals, 'people', v_people, 'yards', v_yards, 'horses', v_horses);
end;
$$;

revoke execute on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
