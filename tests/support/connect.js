// Card payments: runs the app's real supabase/functions (functions.ts), and a stand-in for the Stripe they talk to, which
// knows only what they ask for. It's strict about what matters most: whose account a payment is made in, that the settled
// terms are asked for exactly, and that nothing's made without a key to stop it being made twice.
//
// At /test/ a test can say what happens at Stripe, and what it was asked. Stripe's messages about it are signed and sent to
// the real webhook, as Stripe would.
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { APP, LIVE } = require('./places');
const { SERVICE_KEY } = require('./server');

const VERSION = '2026-12-16.endive';
const SECRETS = { accounts: 'whsec_accounts_for_tests', payments: 'whsec_payments_for_tests' };
const id = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

/** "a[b][0]=c" as { a: { b: { 0: 'c' } } }. */
const read = (form) => {
  const all = {};
  for (const [key, value] of new URLSearchParams(form)) {
    const names = key.split(/[[\]]+/).filter(Boolean);
    let at = all;
    for (const n of names.slice(0, -1)) at = at[n] ??= {};
    at[names.at(-1)] = value;
  }
  return all;
};

module.exports = async function startConnect({ stripe, port, server }) {
  const things = new Map(); // everything it has made, by id
  const before = new Map(); // idempotency key -> what was made, and from what
  const asked = [];
  const make = (prefix, about) => {
    const thing = { id: id(prefix), ...about };
    things.set(thing.id, thing);
    return thing;
  };
  const wrong = (status, message, more) => [status, { error: { type: 'invalid_request_error', message, ...more } }];

  const accountNow = (a) => ({
    id: a.id,
    object: 'v2.core.account',
    configuration: { merchant: { applied: true, capabilities: { card_payments: { status: a.status, status_details: [] } } } },
    requirements: {
      entries: a.due ? [{ awaiting_action_from: 'user', description: 'identity', minimum_deadline: { status: 'currently_due' } }] : [],
    },
  });
  const intentNow = ({ charge, ...p }) => ({ ...p, object: 'payment_intent', latest_charge: charge ?? null });

  function answer(method, url, body, on) {
    const [, version, ...rest] = url.pathname.split('/');
    const what = rest.join('/');
    if (version === 'v2') {
      const f = body ? JSON.parse(body) : {};
      if (method === 'POST' && what === 'core/accounts') return [200, accountNow(make('acct', { ...f, status: 'restricted', due: true }))];
      if (method === 'POST' && what === 'core/account_links') {
        const { return_url: back, refresh_url: again } = f.use_case.account_onboarding;
        if (!things.has(f.account)) return wrong(400, 'No such account');
        if (![back, again].every((u) => u?.startsWith('https://'))) return wrong(400, 'Not a valid URL');
        return [200, { object: 'v2.core.account_link', account: f.account, url: `https://connect.stripe.com/setup/${id('s')}` }];
      }
      const a = things.get(rest[2]);
      return a ? [200, accountNow(a)] : wrong(404, 'No such account');
    }

    // Everything else is in a yard's own account.
    const f = read(body);
    if (!things.has(on)) return wrong(400, 'Only a connected account has these');
    const theirs = (key) => (things.get(key)?.on === on ? things.get(key) : undefined);
    if (what === 'balance') return [200, { object: 'balance', available: [{ currency: 'gbp', amount: 12500 }], pending: [{ currency: 'gbp', amount: 750 }] }];
    if (what === 'payouts') return [200, { object: 'list', data: [{ id: 'po_1', amount: 30000, status: 'paid', arrival_date: 1798761600 }] }];
    if (what === 'checkout/sessions' && method === 'POST') {
      const page = make('cs', { on, object: 'checkout.session', status: 'open', payment_intent: null, fields: f });
      page.url = `https://checkout.stripe.com/c/pay/${page.id}`;
      return [200, page];
    }
    if (what === 'checkout/sessions')
      return [200, { object: 'list', data: [...things.values()].filter((t) => t.on === on && t.payment_intent === url.searchParams.get('payment_intent')) }];
    const t = theirs(rest[0] === 'checkout' ? rest[2] : rest[1]);
    if (!t) return wrong(404, `No such ${rest[0]}`, { code: 'resource_missing' });
    if (what.endsWith('/expire')) {
      if (t.status !== 'open') return wrong(400, 'Only open Checkout Sessions can be expired');
      t.status = 'expired';
    }
    return [200, rest[0] === 'payment_intents' ? intentNow(t) : t];
  }

  // ---- What Stripe says about it.

  async function tell(about, event, { secret = SECRETS[about], at = Date.now() } = {}) {
    const body = JSON.stringify(event);
    const t = Math.floor(at / 1000);
    const signed = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
    const r = await fetch(`http://127.0.0.1:${server}/functions/v1/stripe-webhook`, {
      method: 'POST',
      headers: { 'stripe-signature': `t=${t},v1=${signed}`, 'content-type': 'application/json' },
      body,
    });
    return r.status;
  }
  const snapshot = (type, on, object) => ({ id: id('evt'), object: 'event', type, account: on, api_version: VERSION, livemode: false, data: { object } });
  const pay = (page) => {
    const f = page.fields;
    const amount = Number(f.line_items[0].price_data.unit_amount);
    const p = make('pi', { on: page.on, status: 'succeeded', amount, amount_received: amount, metadata: f.payment_intent_data.metadata,
      application_fee_amount: Number(f.payment_intent_data.application_fee_amount ?? 0) });
    p.charge = { id: id('ch'), object: 'charge', amount, amount_refunded: 0, payment_intent: p.id };
    Object.assign(page, { status: 'complete', payment_intent: p.id });
    return p;
  };

  const forTests = {
    asked: () => asked,
    thing: ({ id: which }) => things.get(which),
    /** How a yard's account stands with Stripe, which then says so. */
    account: async ({ id: which, status, due }) => {
      Object.assign(things.get(which), { status, due });
      const event = { id: id('evt'), object: 'v2.core.event', type: 'v2.core.account[configuration.merchant].capability_status_updated',
        livemode: false, created: new Date().toISOString(), related_object: { id: which, type: 'v2.core.account', url: `/v2/core/accounts/${which}` } };
      return tell('accounts', event);
    },
    /** Someone puts a card in on a payment page. With `quiet`, Stripe hasn't said so yet. */
    pay: async ({ id: which, quiet, times = 1 }) => {
      const p = pay(things.get(which));
      const event = snapshot('payment_intent.succeeded', p.on, intentNow(p));
      const said = [];
      if (!quiet) for (let n = 0; n < times; n++) said.push(await tell('payments', event));
      return { intent: p.id, said };
    },
    /** A card's turned down: on the page, where they can try another, or once they've `finished` with it. */
    fail: async ({ id: which, finished }) => {
      const page = things.get(which);
      const p = pay(page);
      p.status = 'requires_payment_method';
      if (!finished) page.status = 'open';
      return tell('payments', snapshot('payment_intent.payment_failed', p.on, intentNow(p)));
    },
    refund: async ({ id: intent, amount }) => {
      const p = things.get(intent);
      p.charge.amount_refunded += amount;
      return tell('payments', snapshot('charge.refunded', p.on, p.charge));
    },
    dispute: async ({ id: intent }) => {
      const p = things.get(intent);
      const about = { id: id('du'), object: 'dispute', amount: p.amount, payment_intent: intent, evidence_details: { due_by: 1799971200 } };
      const event = snapshot('charge.dispute.created', p.on, about);
      return [await tell('payments', event), await tell('payments', { ...event, id: id('evt') })];
    },
    payout: ({ id: on }) => tell('payments', snapshot('payout.failed', on, { id: id('po'), object: 'payout', amount: 30000 })),
    /** A payment a yard made up in its own account, with somebody else's payment written on it. */
    forge: async ({ on, payment, amount }) => {
      things.set(on, { id: on, status: 'active' });
      const p = make('pi', { on, status: 'succeeded', amount, amount_received: amount, metadata: { card_payment: payment } });
      p.charge = { id: id('ch'), object: 'charge', amount, amount_refunded: 0, payment_intent: p.id };
      return tell('payments', snapshot('payment_intent.succeeded', on, intentNow(p)));
    },
    /** Anything at all, signed however it says. */
    say: ({ about, event, secret, at }) => tell(about, event, { secret, at }),
  };

  const site = http.createServer(async (req, res) => {
    let out;
    try {
      const url = new URL(req.url, 'http://x');
      const pieces = [];
      for await (const piece of req) pieces.push(piece);
      const body = String(Buffer.concat(pieces));
      const test = /^\/test\/(\w+)$/.exec(url.pathname)?.[1];
      if (test) out = [200, (await forTests[test](body ? JSON.parse(body) : {})) ?? null];
      else {
        const on = req.headers['stripe-account'];
        const key = req.headers['idempotency-key'];
        asked.push({ what: `${req.method} ${url.pathname}`, on, key, version: req.headers['stripe-version'], fields: url.pathname.startsWith('/v2') ? body && JSON.parse(body) : read(body) });
        if (req.headers.authorization !== 'Bearer sk_test_tests') out = [401, { error: { message: 'Invalid API Key provided' } }];
        else if (req.method === 'POST' && !key) out = wrong(400, 'Everything made needs an idempotency key');
        else if (before.has(key)) out = before.get(key).body === body ? before.get(key).out : wrong(400, 'That key was used for something else', { type: 'idempotency_error' });
        else {
          out = answer(req.method, url, body, on);
          if (key && out[0] === 200) before.set(key, { body, out });
        }
      }
    } catch (e) {
      out = [500, { error: { message: e.message } }];
    }
    res.writeHead(out[0], { 'content-type': 'application/json' }).end(JSON.stringify(out[1]));
  });
  await new Promise((go, no) => site.once('error', no).listen(stripe, '127.0.0.1', go));

  // ---- The functions.

  const deno = path.join(__dirname, '../node_modules/deno/bin.cjs');
  if (!fs.existsSync(deno)) throw new Error('Deno isn’t here yet. Run: npm ci --prefix tests');
  const folder = path.join(APP, 'supabase/functions');
  const said = [];
  const at = spawn(process.execPath, [deno, 'run', '--no-lock', '--allow-net', '--allow-env', '--allow-read', '--config', path.join(folder, 'deno.json'), path.join(__dirname, 'functions.ts')], {
    env: {
      ...process.env,
      NO_PROXY: '127.0.0.1',
      DENO_NO_UPDATE_CHECK: '1',
      PORT: String(port),
      SUPABASE_URL: `http://127.0.0.1:${server}`,
      SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
      APP_URLS: `https://app.hoofandhome.co.uk,http://127.0.0.1:${LIVE}`,
      STRIPE_SECRET_KEY: 'sk_test_tests',
      STRIPE_STAND_IN: `http://127.0.0.1:${stripe}`,
      STRIPE_WEBHOOK_SECRET_ACCOUNTS: SECRETS.accounts,
      STRIPE_WEBHOOK_SECRET_PAYMENTS: SECRETS.payments,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true, // so that what it starts can be stopped with it
  });
  for (const from of [at.stdout, at.stderr]) from.on('data', (d) => (said.push(String(d)), process.env.SHOW_FUNCTIONS && process.stderr.write(d)));
  const close = async () => {
    try {
      process.kill(-at.pid);
    } catch {
      // It has stopped already.
    }
    site.closeAllConnections();
    site.close();
  };
  for (let tries = 0; ; tries++) {
    if (await fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok, () => false)) break;
    if (at.exitCode !== null || tries > 300) {
      await close();
      throw new Error(`The functions didn’t start:\n${said.join('')}`);
    }
    await new Promise((go) => setTimeout(go, 200));
  }
  return { at: `http://127.0.0.1:${port}`, close };
};
