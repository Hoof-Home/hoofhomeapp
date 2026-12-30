// What the tests of the web app are written with. Every test gets a yard of its own (a copy of the sample yard), a browser
// of its own, signed in as someone in that yard, and short words for what people do: go, tap, fill, see, and so on.
// README.md goes through them.
const { readFileSync } = require('fs');
const { test: base } = require('@playwright/test');
const phonePhoto = require('./photo');
const { SAMPLE, SERVER } = require('./places');

/**
 * DAYS=3 runs the tests as if it were three days from now, in the browser and out of it, to find anything that only works
 * on some days of the week or month.
 */
const AHEAD = Number(process.env.DAYS ?? 0) * 864e5;
const moveClock = (ms) => {
  if (!ms) return;
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...when) {
      if (when.length) super(...when);
      else super(Real.now() + ms);
    }
    static now() {
      return Real.now() + ms;
    }
  };
};
if (process.env.TEST_WORKER_INDEX) moveClock(AHEAD);

/** Stops a test, pointing at the line in it that asked. */
const stop = (why, asker) => {
  const e = new Error(why);
  Error.captureStackTrace(e, asker);
  throw e;
};
function ok(value, why) {
  if (!value) stop(why, ok);
}
function same(got, wanted, what) {
  const [a, b] = [got, wanted].map((x) => JSON.stringify(x));
  if (a !== b) stop(`${what}: got ${a}, wanted ${b}`, same);
}

/** Asks the stand-in server for something only the tests may have (forTests, in server.js). */
async function call(what, body, headers) {
  const r = await fetch(`http://127.0.0.1:${SERVER}/test/${what}`, {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
    headers,
  });
  const answer = await r.json();
  if (!r.ok) throw new Error(`${what}: ${answer.message}`);
  return answer;
}
const sql = (text) => call('sql', text);

/** Days as the app writes them: day(1) is tomorrow as 2026-12-30, label(1) as "Wed 30 Dec", weekday(1) as "Wednesday". */
const at = (n) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
};
const day = (n) => at(n).toLocaleDateString('en-CA');
const weekday = (n) => at(n).toLocaleDateString('en-GB', { weekday: 'long' });
const label = (n) => {
  const part = (which) =>
    at(n)
      .toLocaleDateString('en-GB', { [which]: 'short' })
      .slice(0, 3);
  return `${part('weekday')} ${at(n).getDate()} ${part('month')}`;
};

/** The sample yard gives lessons on Tuesdays, Thursdays and Saturdays: how far off the next such day is, and the next that isn't. */
const teaches = (n) => [2, 4, 6].includes(at(n).getDay());
const LESSONS = [1, 2, 3].find(teaches);
const NO_LESSONS = [2, 3, 4].find((n) => !teaches(n));

const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** The codes for joining a yard, and for recommending it: the sample's own, or as server.js makes them up. */
const codesOf = (home) => {
  const n = home?.yard.slice(2).toUpperCase();
  return home
    ? { owner: `W-${n}`, staff: `STAFF-${n}`, referral: `H-${n}` }
    : { owner: 'WILLOWBROOK', staff: 'STAFF-204816', referral: 'HH-482100' };
};

/** Who's signed in is said with a tag. Without one, it's the yard owner. */
const PEOPLE = { '@staff': 'u_staff', '@olivia': 'u_olivia', '@james': 'u_james', '@nobody': 'nobody' };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const COMPUTER = { viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false };
const size =
  (key) =>
  // eslint-disable-next-line no-empty-pattern -- Playwright wants to be told what it needs from the others: nothing
  async ({}, give, info) =>
    give((info.tags.includes('@computer') ? COMPUTER : PHONE)[key]);

const YARD = 'hoofandhome:yard:y_willowbrook'; // where a browser keeps the sample yard
const UNSENT = 'hoofandhome:unsent'; // and what's still on its way to the server
const ADMINS_ONLY = /^Only Hoof & Home admins can see this/; // what anyone else should get for opening /admin
const THERE = `http://127.0.0.1:${SERVER}/**`; // everything the app asks the server for

/** Runs before the app does. Only once in a tab, so that logging out lasts. */
const enter = ([which, person, yard]) => {
  const done = JSON.parse(sessionStorage.getItem('signed-in') ?? '[]');
  if (done.includes(which)) return;
  sessionStorage.setItem('signed-in', JSON.stringify([...done, which]));
  localStorage.setItem('hh-cookie-consent', 'no');
  const key = yard ? 'sb-127-auth-token' : 'hoofandhome:me';
  if (person) localStorage.setItem(key, JSON.stringify(person));
  else localStorage.removeItem(key);
  if (yard && person) localStorage.setItem('hoofandhome:server-yard', yard);
};

/** Some spaces keep two words on the same line, and nobody can see the difference. */
const anySpace = (words) => (words instanceof RegExp ? new RegExp(words.source.replaceAll(' ', '\\s'), words.flags) : words);

/**
 * Stripe's own pages: "Put a card in" pays and goes on to wherever that leads, "Use a code" does it with a promotion code
 * for some free months, and "Leave Stripe" goes back to the app.
 */
const stripePages = (sql) => async (route) => {
  const url = new URL(route.request().url());
  const id = url.pathname.split('/').pop();
  const [{ f }] = await sql(`select data -> 'fields' as f from stripe.things where id = '${id}'`);
  const to = (address) => `onclick="location.href='${address}'"`;
  let html = `<h1>Stripe</h1><button ${to(f.cancel_url ?? f.return_url)}>Leave Stripe</button>`;
  if (url.search) {
    await sql(`select stripe.finish('${id}')`);
    if (url.search === '?code') await sql(`select stripe.code_makes_it_free('${f.client_reference_id}')`);
    html = `<script>location.replace('${f.success_url}')</script>`;
  } else if (f.success_url) html += `<button ${to('?paid')}>Put a card in</button><button ${to('?code')}>Use a code</button>`;
  await route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Stripe</title>${html}` });
};

/**
 * The words tests are written with, for one person's phone or computer. `home` is only there on the server: the yard's id,
 * and what everyone's called in it. `chosen` is what the test has chosen: the day, and whether Stripe's connected.
 */
function words({ page, context, home, meet, chosen }) {
  let signIns = 0;
  let person;
  /** The sample's u_olivia is somebody new in every yard on the server. */
  const real = (url) =>
    Object.entries(home?.map ?? {}).reduce((text, [short, long]) => text.replace(new RegExp(`\\b${short}\\b`, 'g'), long), url);
  const signIn = async (who) => {
    person = who;
    let session = null;
    if (who !== 'nobody')
      session = home
        ? await call(`session?user=${home.map[who]}`, undefined, chosen.headers)
        : { userId: who, yardId: 'y_willowbrook' };
    await context.addInitScript(enter, [signIns++, session, home?.yard]);
  };
  const ask = (text) => call('sql', text, chosen.headers);
  /** A moment for the app to catch up, and for a pop-up that's closing to have gone: that puts the cursor back where it was. */
  const settle = async () => {
    await page.waitForTimeout(250);
    const closed = () =>
      [...document.querySelectorAll('[aria-modal]')].every((e) => getComputedStyle(e).pointerEvents !== 'none');
    await page.waitForFunction(closed, null, { timeout: 3000 }).catch(() => {});
  };
  /** Waits for whatever was just done to be saved. */
  const saved = async () => {
    await page.waitForTimeout(350);
    // Longer if it's still working on it. (If it's on its way to another page, there's nothing to wait for.)
    await page.evaluate(() => new Promise((go) => requestIdleCallback(go, { timeout: 3000 }))).catch(() => {});
    if (home) await page.waitForFunction((k) => !localStorage.getItem(k), UNSENT);
  };
  const onServer = () => call(`db?yard=${home.yard}`);
  const inBrowser = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), YARD);
  const box = (label) => page.getByLabel(label, { exact: true }).first();
  const path = () => new URL(page.url()).pathname + new URL(page.url()).search;

  const go = async (url) => {
    await page.goto(real(url));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.body.innerText.length > 60);
    await settle();
  };
  return {
    signIn,
    /** Opens a page. */
    go,
    /** Presses the button (or link, or whatever `role` says) with this name. */
    tap: async (name, { role = 'button', exact, nth = 0 } = {}) => {
      await page.getByRole(role, { name, exact }).nth(nth).click();
      await settle();
    },
    /** Presses a button in a pop-up, such as the "Delete" in "Delete this visit?" */
    answer: async (name) => {
      await page.getByRole('dialog').getByRole('button', { name, exact: true }).last().click();
      await settle();
    },
    /** Types into the box with this label. */
    fill: async (label, text) => {
      await box(label).fill(text);
      await page.waitForTimeout(80);
    },
    /** What's in the box with this label. */
    value: (label) => box(label).inputValue(),
    /** Presses a button that asks for a picture, and gives it one: a photo as a phone takes them, unless it's told which. */
    photo: async (name, file) => {
      const [asked] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name }).first().click()]);
      await asked.setFiles(file ?? (await phonePhoto(context.browser())));
    },
    /** Presses something that gives a file, and reads it. */
    download: async (name, { role = 'button' } = {}) => {
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole(role, { name }).first().click()]);
      return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
    },
    /** Waits for these words to be on the page. */
    see: async (text, { exact, timeout = 5000 } = {}) => {
      const there = page.getByText(anySpace(text), { exact }).filter({ visible: true }).first().waitFor({ timeout });
      await there.catch(() => {
        throw new Error(`Can’t see ${text}`);
      });
    },
    /** Checks these words aren't on the page. With a timeout, they have that long to go. */
    gone: async (text, { timeout } = {}) => {
      const there = page.getByText(anySpace(text)).filter({ visible: true });
      if (timeout)
        await there
          .first()
          .waitFor({ state: 'hidden', timeout })
          .catch(() => {}); // said below
      else await page.waitForTimeout(200);
      if (await there.count()) throw new Error(`Still shows ${text}`);
    },
    /** All the words on the page. */
    text: async () => (await page.evaluate(() => document.body.innerText)).replaceAll('\u00a0', ' '),
    /** Where we are, such as "/yard/billing". */
    path,
    /** Waits to be taken to a page, such as "/yard/billing". */
    arrive: async (url) => {
      const there = () => path() === real(url);
      await page.waitForURL(there).catch(() => {
        throw new Error(`Went to ${path()}, not ${url}`);
      });
      await settle();
    },
    /** The yard as it's saved (src/data/types.ts says what's in one), once what was just done has been. */
    db: async () => {
      await saved();
      return home ? onServer() : inBrowser();
    },
    /** Changes the yard before the page opens, or behind its back on the server. */
    prep: async (change) => {
      if (home) {
        const yard = await onServer();
        change(yard);
        return call(`put?yard=${home.yard}`, yard);
      }
      await page.goto('/yard');
      await page.waitForFunction((k) => !!localStorage.getItem(k), YARD);
      await page.waitForTimeout(400);
      const yard = await inBrowser();
      change(yard);
      return page.evaluate(([k, y]) => localStorage.setItem(k, y), [YARD, JSON.stringify(yard)]);
    },
    /** Someone else in the same yard takes over this phone, and opens a page. */
    as: async (who, url) => {
      await saved();
      await signIn(who);
      await go(url);
    },
    /** Someone else in the same yard opens a page on a phone of their own. Gives back all these words, for theirs. */
    other: async (who, url) => {
      const theirs = await meet(home);
      await theirs.signIn(who);
      await theirs.go(url);
      return theirs;
    },
    /** Another yard, Oakfield Livery: its id on the server, and its codes. The sample has one already. */
    oakfield: async () => {
      if (!home) return { owner: 'OAKFIELD', referral: 'HH-731900' };
      const yard = await call('seed', { ...(await onServer()), notifications: [] });
      await sql(`update public.yards set settings = settings || '{"name":"Oakfield Livery"}' where id = '${yard.yard}'`);
      return { id: yard.yard, ...codesOf(yard) };
    },
    /** Makes it another day, such as 2027-02-10, from the next page that's opened. The server's told too. */
    date: async (iso) => {
      // A change that's a month old before it's sent is let go.
      if (page.url().startsWith('http')) await saved();
      const ms = Math.round((Date.parse(iso) - Date.parse(day(0))) / 864e5) * 864e5;
      await context.addInitScript(moveClock, ms - chosen.moved);
      chosen.moved = ms;
      chosen.headers['x-test-day'] = iso;
      await context.setExtraHTTPHeaders(chosen.headers);
      // It's a while since the server last asked Stripe about this yard.
      if (home) await sql(`update public.yard_plans set checked_at = null where yard_id = '${home.yard}'`);
      await signIn(person);
    },
    /** Stripe, which takes what the yard pays for the app. It isn't connected until a test says so. */
    stripe: {
      on: async (key = 'sk_live_tests') => {
        chosen.headers['x-test-stripe-key'] = key;
        await context.setExtraHTTPHeaders(chosen.headers);
        await context.route(/^https:\/\/\w+\.stripe\.com\//, stripePages(ask));
      },
      /** Something happens to the yard's payments there: payment_fails, payment_works, code_makes_it_free, they_stop or it_ends (stripe.sql). */
      does: (what) => ask(`select stripe.${what}('${home.yard}')`),
      /** Someone pays on this payment page, wherever they have it open. */
      finish: (page) => ask(`select stripe.finish('${page}')`),
    },
    /** The signal: none, back again, or so weak that everything takes this many milliseconds longer. */
    signal: {
      off: () => context.route(THERE, (r) => r.abort()),
      on: () => context.unroute(THERE),
      weak: (ms) =>
        context.route(THERE, async (r) => {
          await wait(ms);
          await r.continue().catch(() => {}); // the page may have gone by now
        }),
    },
    codes: codesOf(home),
    home,
    page,
    context,
  };
}

const NAMES =
  'go tap answer fill value photo download see gone text path arrive db prep as other oakfield date stripe signal codes home'.split(
    ' ',
  );
/** Makes each word a step of the test, so that if one fails, it's the line in the test that's pointed at. */
const inSteps = (all) => {
  for (const [name, does] of Object.entries(all)) {
    if (typeof does !== 'function' || name === 'path') continue;
    const title = (a) => [name, ...a.filter((x) => typeof x === 'string' || x instanceof RegExp)].join(' ');
    all[name] = async (...a) => await base.step(title(a), () => does(...a), { box: true });
  }
  return all;
};

const test = base.extend({
  server: [false, { option: true, scope: 'worker' }],
  viewport: size('viewport'),
  isMobile: size('isMobile'),
  hasTouch: size('hasTouch'),

  /** The sample yard as the app would make it today, to put on the server for each test. */
  sampleYard: [
    async ({ browser, server }, give) => {
      if (!server) return give(undefined);
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.addInitScript(enter, [0, { userId: 'u_yard', yardId: 'y_willowbrook' }]);
      await page.goto(`http://127.0.0.1:${SAMPLE}/yard`);
      await page.waitForFunction((k) => !!localStorage.getItem(k), YARD);
      await page.waitForTimeout(900);
      const yard = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), YARD);
      await page.close();
      await context.close();
      await give(yard);
    },
    { scope: 'worker' },
  ],

  /** All of a test's words in one, for passing on. Each is there by itself too: `async ({ go, tap }) => …`. */
  api: async ({ page, context, browser, sampleYard }, give, info) => {
    const errors = [];
    const others = [];
    const watch = (p) => {
      p.setDefaultTimeout(6000);
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    };
    const chosen = { moved: 0, headers: {} };
    /** A new phone, for someone else in the yard. */
    const meet = async (home) => {
      const theirs = await browser.newContext({ ...PHONE, extraHTTPHeaders: chosen.headers });
      others.push(theirs);
      await theirs.addInitScript(moveClock, AHEAD + chosen.moved);
      const screen = await theirs.newPage();
      watch(screen);
      return inSteps(words({ page: screen, context: theirs, home, meet, chosen }));
    };
    watch(page);
    await context.addInitScript(moveClock, AHEAD);
    const home = sampleYard && (await call('seed', sampleYard));
    const { signIn, ...api } = words({ page, context, home, meet, chosen });
    await signIn(info.tags.map((t) => PEOPLE[t]).find(Boolean) ?? 'u_yard');
    await give(inSteps(api));
    for (const theirs of others) await theirs.close();

    // Whatever a test was about, it fails if the page had an error or the server refused something, unless it says so.
    const refused =
      home && !info.tags.includes('@refusals-expected') ? await call(`refused?users=${Object.values(home.map)}`) : [];
    const real = refused.filter((r) => !ADMINS_ONLY.test(r.message));
    if (real.length) throw new Error(`The server refused something: ${real[0].message} (${real[0].what})`);
    // With no signal, the browser says so itself.
    const expected = info.tags.includes('@errors-expected') ? /./ : refused.length ? /net::ERR|status of 4\d\d/ : /net::ERR/;
    const unexpected = errors.filter((e) => !expected.test(e));
    if (unexpected.length) throw new Error(`There was an error on the page: ${unexpected[0].slice(0, 600)}`);
  },
  ...Object.fromEntries(NAMES.map((name) => [name, async ({ api }, give) => give(api[name])])),
});

module.exports = { test, ok, same, call, sql, day, label, weekday, wait, LESSONS, NO_LESSONS };
