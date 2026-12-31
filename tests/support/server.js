// A stand-in for Supabase, the service the live app talks to: signing in, reading and saving records, photos, and hearing
// of other people's changes as they happen. Behind it is a real Postgres with the app's real rules (database.js), and
// everything is asked for as the person signed in, so what the database allows and refuses here is what it would for real.
const crypto = require('crypto');
const http = require('http');
const pg = require('pg');
const { WebSocketServer } = require('ws');

// Times as Supabase writes them, rather than as JavaScript dates.
pg.types.setTypeParser(1184, (t) => t.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));

/** Lists of things in a yard, in the order the app saves them. */
const KINDS = [
  'users',
  'stables',
  'paddocks',
  'services',
  'horses',
  'yardVisits',
  'visits',
  'bookings',
  'lessons',
  'events',
  'updates',
  'threads',
  'barnGroups',
  'careRequests',
  'serviceRequests',
  'invoices',
  'payments',
  'notifications',
];
/** What only the yard team may read, which is kept in rows of its own. */
const PRIVATE = { users: ['checks', 'notes', 'ownPrices'], careRequests: ['yardNote'], serviceRequests: ['yardNote'] };

/** What the database is asked for when a list of names comes from a web address. */
const name = (s) => `"${s.replace(/"/g, '')}"`;
const base64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
/** Who a sign-in belongs to. */
const personIn = (token) => {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).sub;
  } catch {
    return undefined;
  }
};

/** The key supabase/functions use, which may do anything. */
const SERVICE_KEY = 'service-key-for-tests';

async function startServer({ port, database, functions }) {
  const pool = new pg.Pool({ ...database, max: 16 });
  const one = async (sql, args) => (await pool.query(sql, args)).rows[0];
  /** Everything anyone has asked for, and what they were refused, for the tests to look at. */
  const asked = [];
  const refused = [];

  /**
   * Asks the database something. A test may have chosen the day, or a key for Stripe (helpers.js): its browsers then say
   * so with everything they ask, and it's only so for them.
   */
  async function inTest(req, ask) {
    const { 'x-test-day': day = '', 'x-test-stripe-key': key = '' } = req.headers;
    const c = await pool.connect();
    try {
      await c.query('begin');
      if (day || key)
        await c.query("select set_config('tests.today', $1, true), set_config('tests.stripe_key', $2, true)", [day, key]);
      const answer = await ask(c);
      await c.query('commit');
      return answer;
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  }
  /** The same, as the person asking, so the rules about who sees what apply. */
  const as = (req, ask) =>
    inTest(req, async (c) => {
      const claims = req.service ? { role: 'service_role' } : req.user ? { sub: req.user, role: 'authenticated' } : { role: 'anon' };
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await c.query(`set local role ${claims.role}`);
      return ask(c);
    });

  // ---- Reading and saving records. Only what the app asks for is understood; anything else fails loudly.

  /** "?yard_id=eq.y_1&id=in.(a,b)" as SQL. */
  function where(params, args) {
    const rules = [];
    for (const [key, value] of params) {
      if (['select', 'order', 'limit', 'offset', 'columns'].includes(key)) continue;
      const [, how, what] = /^(eq|in)\.(.*)$/s.exec(value) ?? [];
      if (how === 'eq') {
        args.push(what);
        rules.push(key.endsWith('_at') ? `${name(key)} = $${args.length}::timestamptz` : `${name(key)}::text = $${args.length}`);
      } else if (how === 'in') {
        const each = [...what.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)];
        args.push(each.map((m) => (m[1] ?? m[2]).replace(/\\(.)/g, '$1')));
        rules.push(`${name(key)}::text = any($${args.length})`);
      } else throw new Error(`The stand-in server doesn’t know the filter ${key}=${value}`);
    }
    return rules.length ? ` where ${rules.join(' and ')}` : '';
  }

  /** "id,settings,phone:data->>phone" as SQL. */
  const columns = (list) =>
    (list || '*')
      .split(',')
      .map((column) => {
        if (column === '*') return '*';
        const [called, from] = column.includes(':') ? column.split(':') : [undefined, column];
        const [, whole, part] = /^(\w+)->>(\w+)$/.exec(from) ?? [];
        if (part) return `${name(whole)}->>'${part}' as ${name(called ?? part)}`;
        return name(from) + (called ? ` as ${name(called)}` : '');
      })
      .join(', ');

  const TYPES = {
    p_settings: 'jsonb',
    p_codes: 'jsonb',
    p_records: 'jsonb',
    p_rows: 'jsonb',
    p_months: 'int',
    p_fresh: 'boolean',
    p_ready: 'boolean',
    p_due: 'boolean',
    p_failed: 'boolean',
    p_received: 'int',
    p_refunded: 'int',
    p_amount: 'int',
    p_by: 'date',
  };
  async function records(req, url, body) {
    const table = url.pathname.slice('/rest/v1/'.length);
    const params = url.searchParams;
    const args = [];

    if (table.startsWith('rpc/')) {
      const given = Object.entries(body ? JSON.parse(body) : {}).map(([key, value]) => {
        args.push(TYPES[key] === 'jsonb' ? JSON.stringify(value) : value);
        return `${name(key)} => $${args.length}::${TYPES[key] ?? 'text'}`;
      });
      const { rows } = await as(req, (c) => c.query(`select public.${name(table.slice(4))}(${given.join(', ')}) as r`, args));
      const answer = rows[0]?.r;
      return answer === '' || answer === undefined ? [204] : [200, answer];
    }

    if (req.method === 'GET') {
      const rules = where(params, args);
      const order = (params.get('order') ?? '')
        .split(',')
        .filter(Boolean)
        .map((o) => name(o.split('.')[0]) + (o.includes('.desc') ? ' desc' : ''));
      const sql = [
        `select ${columns(params.get('select'))} from public.${name(table)}${rules}`,
        order.length && `order by ${order.join(', ')}`,
        params.get('limit') && `limit ${Number(params.get('limit'))}`,
        params.get('offset') && `offset ${Number(params.get('offset'))}`,
      ];
      const { rows } = await as(req, (c) =>
        c.query(`select row_to_json(t) as r from (${sql.filter(Boolean).join(' ')}) t`, args),
      );
      if (!/vnd\.pgrst\.object/.test(req.headers.accept)) return [200, rows.map((x) => x.r)];
      if (rows.length === 1) return [200, rows[0].r];
      return [406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }];
    }

    const back = /return=representation/.test(req.headers.prefer) ? ` returning ${columns(params.get('select'))}` : '';
    if (req.method === 'POST') {
      const rows = [JSON.parse(body)].flat();
      const keys = Object.keys(rows[0]).map(name).join(', ');
      const sql = `insert into public.${name(table)} (${keys}) select ${keys} from jsonb_populate_recordset(null::public.${name(table)}, $1::jsonb)`;
      const saved = await as(req, (c) => c.query(sql + back, [JSON.stringify(rows)]));
      return back ? [201, saved.rows] : [201];
    }
    if (req.method === 'PATCH') {
      const set = Object.entries(JSON.parse(body)).map(([key, value]) => {
        args.push(value !== null && typeof value === 'object' ? JSON.stringify(value) : value);
        return `${name(key)} = $${args.length}`;
      });
      const sql = `update public.${name(table)} set ${set.join(', ')}${where(params, args)}`;
      const saved = await as(req, (c) => c.query(sql + back, args));
      return back ? [200, saved.rows] : [204];
    }
    if (req.method === 'DELETE') {
      await as(req, (c) => c.query(`delete from public.${name(table)}${where(params, args)}`, args));
      return [204];
    }
    return [405, { message: `The stand-in server doesn’t know ${req.method}` }];
  }

  // ---- Signing in. Emails aren't sent: the code in one is always 123456, and an address with "needs-confirming" in it
  // has to be confirmed first.

  const renewals = new Map(); // renewal token -> whose it is
  const userFor = (u) => ({
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.email_confirmed_at,
    user_metadata: u.raw_user_meta_data ?? {},
    app_metadata: { provider: 'email' },
    created_at: u.created_at,
    identities: [],
  });
  /** It lasts a day, from the day it is for whoever's signing in. */
  const signIn = (u, day) => {
    const ahead = Math.max(0, day ? Date.parse(`${day}T23:59:59`) - Date.now() : 0);
    const expires = Math.floor((Date.now() + ahead) / 1000) + 24 * 3600;
    const renewal = crypto.randomBytes(9).toString('hex');
    renewals.set(renewal, u.id);
    const claims = { sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp: expires, session_id: renewal };
    return {
      access_token: `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64(claims)}.c2ln`,
      token_type: 'bearer',
      expires_in: expires - Math.floor(Date.now() / 1000),
      expires_at: expires,
      refresh_token: renewal,
      user: userFor(u),
    };
  };
  const no = (status, code, message) => [status, { code: status, error_code: code, msg: message, message }];

  async function accounts(req, url, body) {
    const { user } = req;
    const day = req.headers['x-test-day'];
    const what = url.pathname.slice('/auth/v1/'.length);
    const given = body ? JSON.parse(body) : {};
    if (what === 'signup') {
      if (await one('select 1 from auth.users where email = lower($1)', [given.email])) {
        return no(422, 'user_already_exists', 'User already registered');
      }
      const confirm = given.email.includes('needs-confirming');
      const u = await one(
        `insert into auth.users (email, password, raw_user_meta_data, email_confirmed_at, created_at)
         values (lower($1), $2, $3, case when $4 then null else now() end, coalesce($5::timestamptz, now())) returning *`,
        [given.email, given.password, JSON.stringify(given.data ?? {}), confirm, day],
      );
      return [200, confirm ? userFor(u) : signIn(u, day)];
    }
    if (what === 'token') {
      const renewing = url.searchParams.get('grant_type') === 'refresh_token';
      const u = renewing
        ? await one('select * from auth.users where id = $1', [renewals.get(given.refresh_token)])
        : await one('select * from auth.users where email = lower($1) and password = $2', [given.email, given.password]);
      if (!u) return no(400, 'invalid_credentials', 'Invalid login credentials');
      if (!u.email_confirmed_at) return no(400, 'email_not_confirmed', 'Email not confirmed');
      await pool.query('update auth.users set last_sign_in_at = now() where id = $1', [u.id]);
      return [200, signIn(u, day)];
    }
    if (what === 'user') {
      if (!user) return no(401, 'no_authorization', 'No session');
      if (req.method === 'PUT') {
        await pool.query(
          'update auth.users set password = coalesce($2, password), raw_user_meta_data = raw_user_meta_data || $3 where id = $1',
          [user, given.password, JSON.stringify(given.data ?? {})],
        );
      }
      const u = await one('select * from auth.users where id = $1', [user]);
      return u ? [200, userFor(u)] : no(403, 'user_not_found', 'User from sub claim in JWT does not exist');
    }
    if (what === 'verify') {
      const u = given.token === '123456' && (await one('select * from auth.users where email = lower($1)', [given.email]));
      return u ? [200, signIn(u, day)] : no(403, 'otp_expired', 'Token has expired or is invalid');
    }
    if (what === 'recover') return [200, {}];
    if (what === 'logout') return [204];
    return no(404, 'not_found', `The stand-in server doesn’t know ${what}`);
  }

  // ---- Photos.

  async function photos(req, url, raw) {
    const SIGN = '/storage/v1/object/sign/yard-files';
    const link = (file) => `/object/sign/yard-files/${file}?token=t`;
    if (req.method === 'POST' && url.pathname === SIGN) {
      const { paths } = JSON.parse(raw);
      const { rows } = await as(req, (c) => c.query('select name from storage.objects where name = any($1)', [paths]));
      const theirs = new Set(rows.map((x) => x.name));
      const why = 'Either the object does not exist or you do not have access to it';
      return [
        200,
        paths.map((path) =>
          theirs.has(path) ? { path, signedURL: link(path), error: null } : { path, signedURL: null, error: why },
        ),
      ];
    }
    const [, sign, file] = /^\/storage\/v1\/object\/(sign\/)?yard-files\/(.+)$/.exec(decodeURIComponent(url.pathname)) ?? [];
    if (!file) return [404, { message: 'Not found' }];
    if (req.method === 'GET') {
      const found = await one('select body, mime from storage.objects where name = $1', [file]);
      return found ? [200, found.body, found.mime] : [404, { message: 'Object not found' }];
    }
    if (sign) {
      const { rows } = await as(req, (c) => c.query('select 1 from storage.objects where name = $1', [file]));
      return rows.length ? [200, { signedURL: link(file) }] : [400, { message: 'Object not found' }];
    }
    const sql = "insert into storage.objects (bucket_id, name, body, mime) values ('yard-files', $1, $2, $3)";
    await as(req, (c) => c.query(sql, [file, raw, req.headers['content-type']]));
    return [200, { Key: `yard-files/${file}`, path: file }];
  }

  // ---- For the tests: whole yards, put in and read back at once. In a test everyone and everything keeps the short name
  // it has in the sample yard (u_olivia); on the server each yard's people have long ids of their own, as they do for real.

  const names = new Map(); // yard -> { short: real }
  const swap = (yard, pairs) =>
    pairs.reduce((text, [from, to]) => text.replace(new RegExp(`\\b${from}\\b`, 'g'), to), JSON.stringify(yard));

  async function putYard(id, yard, isNew) {
    const db = JSON.parse(swap(yard, Object.entries(names.get(id))));
    // How it stands with what it pays us is worked out by the database, from what the stand-in for Stripe says.
    const { id: _id, code: _code, staffCode: _staffCode, referralCode: _referralCode, plan: _plan, ...settings } = db.yard;
    const c = await pool.connect();
    const add = (kind, itemId, data, pos = null) =>
      c.query('insert into public.records (yard_id, kind, id, data, pos) values ($1, $2, $3, $4, $5)', [
        id,
        kind,
        itemId,
        JSON.stringify(data),
        pos,
      ]);
    try {
      await c.query('begin');
      if (isNew) {
        // It signed up once there was a price, so it pays, whichever day the tests are run on.
        await c.query("select set_config('tests.today', '2027-01-04', true)");
        const code = id.slice(2).toUpperCase();
        await c.query('insert into public.yards (id, settings, former) values ($1, $2, $3)', [id, settings, db.former ?? {}]);
        const codes = [`W-${code}`, `STAFF-${code}`, `H-${code}`, { on: false }];
        await c.query('insert into public.yard_codes values ($1, $2, $3, $4, $5)', [id, ...codes]);
        for (const u of db.users) {
          u.email = u.email.replace('@', `.${code.toLowerCase()}@`); // two people can't have the same one
          await c.query(
            "insert into auth.users (id, email, password, email_confirmed_at, raw_user_meta_data) values ($1, $2, 'hoofandhome', now(), $3)",
            [u.id, u.email, { name: u.name, phone: u.phone }],
          );
          await c.query('insert into public.memberships (yard_id, user_id, role) values ($1, $2, $3)', [id, u.id, u.role]);
        }
      } else {
        await c.query('update public.yards set settings = $2 where id = $1', [id, settings]);
        await c.query('alter table public.records disable trigger records_after_delete');
        await c.query('delete from public.records where yard_id = $1', [id]);
        await c.query('alter table public.records enable trigger records_after_delete');
      }
      for (const kind of KINDS)
        for (const [pos, item] of (db[kind] ?? []).entries()) {
          const itemId = kind === 'barnGroups' ? item.barn : item.id;
          const hidden = Object.fromEntries((PRIVATE[kind] ?? []).filter((k) => item[k] !== undefined).map((k) => [k, item[k]]));
          const shown = Object.fromEntries(Object.entries(item).filter(([k]) => !(k in hidden)));
          await add(kind, itemId, shown, kind === 'notifications' ? null : pos);
          if (Object.keys(hidden).length) await add(`private_${kind}`, itemId, hidden);
        }
      await c.query('commit');
    } catch (e) {
      await c.query('rollback');
      throw e;
    } finally {
      c.release();
    }
  }

  async function getYard(id) {
    const y = await one('select * from public.yards join public.yard_codes on yard_id = id where id = $1', [id]);
    const { rows } = await pool.query(
      'select kind, id, data from public.records where yard_id = $1 order by pos nulls last, id',
      [id],
    );
    const hidden = new Map(rows.map((r) => [`${r.kind}:${r.id}`, r.data]));
    const all = (kind) =>
      rows.filter((r) => r.kind === kind).map((r) => ({ ...r.data, ...hidden.get(`private_${kind}:${r.id}`) }));
    const yard = {
      yard: { ...y.settings, id, code: y.code, staffCode: y.staff_code, referralCode: y.referral_code, plan: y.plan },
      former: y.former,
      ...Object.fromEntries(KINDS.map((kind) => [kind, all(kind)])),
    };
    return JSON.parse(
      swap(
        yard,
        Object.entries(names.get(id) ?? {}).map(([short, real]) => [real, short]),
      ),
    );
  }

  let slowGoodbye = 0;
  const forTests = {
    /** Puts a yard in as a new one, and says what everyone in it is called there. */
    async seed({ body }) {
      const yard = JSON.parse(body);
      const id = `y_${crypto.randomBytes(4).toString('hex')}`;
      const map = Object.fromEntries(yard.users.map((u) => [u.id, crypto.randomUUID()]));
      map[yard.yard.id] = id;
      names.set(id, map);
      await putYard(id, yard, true);
      return { yard: id, map };
    },
    db: ({ params }) => getYard(params.get('yard')),
    put: async ({ params, body }) => void (await putYard(params.get('yard'), JSON.parse(body))),
    session: async ({ params, req }) =>
      signIn(await one('select * from auth.users where id = $1', [params.get('user')]), req.headers['x-test-day']),
    /** What these people have asked for since a moment, and what they've been refused. */
    asked: ({ params }) =>
      asked.filter((a) => a.at >= Number(params.get('since')) && params.get('users').includes(a.user ?? 'nobody')),
    refused: ({ params }) => refused.filter((r) => params.get('users').includes(r.user ?? 'nobody')),
    files: async ({ params }) => {
      const sql = 'select name, mime, length(body) as size from storage.objects where name like $1';
      return (await pool.query(sql, [`${params.get('yard')}/%`])).rows;
    },
    /** Asks the database anything, as someone who may do anything. */
    sql: ({ body, req }) => inTest(req, async (c) => (await c.query(body)).rows ?? []),
    /** Milliseconds to take over the last of someone hearing about a yard, when they swap to another. */
    goodbye: ({ params }) => void (slowGoodbye = Number(params.get('ms'))),
  };

  // ---- Hearing of other people's changes. As on Supabase, people only hear of what they may see, except that everyone
  // listening hears that something was removed (but not what).

  const listeners = new Set();
  const live = new WebSocketServer({ noServer: true });
  live.on('connection', (socket) => {
    socket.topics = new Map();
    listeners.add(socket);
    socket.on('close', () => listeners.delete(socket));
    socket.on('error', () => {});
    socket.on('message', (m) => {
      const [join, ref, topic, event, payload] = JSON.parse(m);
      const send = (to, what, about) => socket.readyState === 1 && socket.send(JSON.stringify([join, to, topic, what, about]));
      const fine = (response) => send(ref, 'phx_reply', { status: 'ok', response });
      if (event === 'phx_join') {
        const wants = payload.config.postgres_changes.map((c, i) => ({ id: i + 1, ...c }));
        const tell = (ids, data) => send(null, 'postgres_changes', { ids, data });
        socket.topics.set(topic, { wants, user: personIn(payload.access_token ?? ''), tell });
        fine({ postgres_changes: wants });
        send(null, 'system', {
          extension: 'postgres_changes',
          status: 'ok',
          message: 'Subscribed to PostgreSQL',
          channel: topic,
        });
      } else if (event === 'phx_leave') {
        socket.topics.delete(topic);
        setTimeout(() => fine({}), slowGoodbye);
      } else if (event === 'heartbeat') fine({});
    });
  });

  async function tellListeners(change) {
    const { table, op, yard, kind, id, by, at, owner, shared } = change;
    const removed = op === 'DELETE';
    const key = table === 'yards' ? { id: yard } : { yard_id: yard, kind, id };
    for (const socket of listeners)
      for (const { wants, user, tell } of socket.topics.values()) {
        const hits = wants.filter((w) => w.table === table && (removed || w.filter?.endsWith(`=eq.${yard}`)));
        if (!hits.length || !user) continue;
        if (!removed) {
          const sql = 'select role from public.memberships where yard_id = $1 and user_id = $2';
          const role = (await one(sql, [yard, user]))?.role;
          const mine = owner === user;
          const may =
            table === 'yards' ||
            {
              yard: true,
              staff: !['invoices', 'payments'].includes(kind) && (kind !== 'notifications' || mine),
              owner: shared || mine,
            }[role];
          if (!role || !may) continue;
        }
        tell(
          hits.map((h) => h.id),
          {
            schema: 'public',
            table,
            commit_timestamp: new Date().toISOString(),
            type: op,
            columns: [],
            record: removed ? {} : { ...key, updated_by: by, updated_at: at },
            old_record: op === 'INSERT' ? {} : key,
            errors: null,
          },
        );
      }
  }
  await pool.query(`
    create function public.for_tests_tell() returns trigger language plpgsql security definer as $$
    declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
    begin
      perform pg_notify('changes', json_build_object(
        'table', tg_table_name, 'op', tg_op, 'yard', case when tg_table_name = 'yards' then r->>'id' else r->>'yard_id' end,
        'kind', r->>'kind', 'id', r->>'id', 'by', r->>'updated_by', 'at', r->>'updated_at',
        'owner', r->>'owner_id', 'shared', (r->>'shared')::boolean)::text);
      return null;
    end $$;
    create trigger for_tests_tell after insert or update or delete on public.records for each row execute function public.for_tests_tell();
    create trigger for_tests_tell after update on public.yards for each row execute function public.for_tests_tell();`);
  const ear = new pg.Client(database);
  await ear.connect();
  await ear.query('listen changes');
  ear.on('notification', ({ payload }) => void tellListeners(JSON.parse(payload)));

  // ---- The functions that deal with card payments are the real ones, running beside this (functions.ts).

  async function cardFunctions(req, url, raw) {
    if (!functions) return [404, { message: 'Requested function was not found' }];
    const { host: _host, connection: _connection, 'content-length': _length, ...headers } = req.headers;
    const r = await fetch(`${functions}${url.pathname}`, { method: req.method, headers, body: raw });
    return [r.status, Buffer.from(await r.arrayBuffer()), r.headers.get('content-type') ?? 'text/plain'];
  }

  // ---- The server itself.

  async function answer(req, res) {
    const url = new URL(req.url, 'http://x');
    const pieces = [];
    for await (const piece of req) pieces.push(piece);
    const raw = Buffer.concat(pieces);
    const user = (req.user = personIn(req.headers.authorization ?? ''));
    req.service = req.headers.authorization === `Bearer ${SERVICE_KEY}`;
    const test = /^\/test\/(\w+)$/.exec(url.pathname)?.[1];
    // Only the tests may use what's here for them: no web page that happens to be open on this computer can.
    if (test && (req.headers.origin || req.headers.host !== `127.0.0.1:${port}`)) return res.writeHead(403).end();
    if (!test)
      asked.push({
        user,
        what: `${req.method} ${url.pathname}${/logout$/.test(url.pathname) ? url.search : ''}`,
        at: Date.now(),
      });

    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*',
      'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,HEAD',
      'access-control-expose-headers': '*',
      'access-control-max-age': '600',
    };
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
    let out;
    try {
      if (test) out = [200, (await forTests[test]({ params: url.searchParams, body: String(raw), req })) ?? {}];
      else if (url.pathname.startsWith('/rest/')) out = await records(req, url, String(raw));
      else if (url.pathname.startsWith('/functions/v1/')) out = await cardFunctions(req, url, raw);
      else if (url.pathname.startsWith('/auth/')) out = await accounts(req, url, String(raw));
      else if (url.pathname.startsWith('/storage/')) out = await photos(req, url, raw);
      else out = [404, {}];
    } catch (e) {
      const status = e.code === '42501' ? 403 : /^23(505|503)$/.test(e.code) ? 409 : 400;
      out = [status, { code: e.code, message: e.message, details: e.detail ?? null, hint: null }];
      refused.push({ user, what: `${req.method} ${url.pathname} ${String(raw).slice(0, 400)}`, message: e.message });
    }
    const [status, data, type = 'application/json'] = out;
    res.writeHead(status, { ...cors, ...(data === undefined ? {} : { 'content-type': type }) });
    res.end(data === undefined || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  }

  const server = http.createServer((req, res) => void answer(req, res));
  server.on('upgrade', (req, socket, head) => live.handleUpgrade(req, socket, head, (ws) => live.emit('connection', ws)));
  await new Promise((go, stop) => server.once('error', stop).listen(port, '127.0.0.1', go));
  return {
    async close() {
      for (const socket of listeners) socket.terminate();
      server.closeAllConnections();
      server.close();
      await Promise.allSettled([ear.end(), pool.end()]);
    },
  };
}

module.exports = Object.assign(startServer, { SERVICE_KEY });
