// What a yard pays Hoof & Home: who's free for good, setting it up, what's said when a payment fails or stops, free months for
// telling another yard, and sharing it between the horse owners. On the server Stripe is a stand-in, and no money goes anywhere.
const { readFileSync } = require('fs');
const path = require('path');
const { test, ok, same, sql } = require('../support/helpers');
const { APP } = require('../support/places');

// In turn, as the admin page has the server ask Stripe about every yard at once.
test.describe.configure({ mode: 'default' });

const PAGE = '/yard-settings?tab=Subscription';
const NOT_PAYING = { on: true };
const FOR_GOOD = '9999-12-31';
const PAYING = { on: true, state: 'paying', since: '2027-01-05', next: '2027-03-05' };

/** Makes it a day when payments are open and this yard hasn't set its own up yet. */
async function notPaying({ date, stripe, prep, home }, day = '2027-01-05') {
  await date(day);
  if (home) await stripe.on();
  else await prep((yard) => void (yard.yard.plan = NOT_PAYING));
}
/** Sets the payment up, from the page for it. */
async function setUp({ tap, answer, see, home }, button = 'Set up payment') {
  await tap(button);
  if (home) await tap('Put a card in');
  else await answer('Set up');
  await see('Paying');
}
const told = (yard, words) => yard.notifications.filter((n) => words.test(n.title)).map((n) => n.userId);
const added = (yard) => yard.invoices.filter((i) => !/^(i[1-4]|i_10\d\d)$/.test(i.id));
/** What each invoice has on it for the app, by who it's for. */
const shares = (invoices) =>
  invoices
    .map((i) => `${i.ownerId}: ${i.lines.filter((l) => /^Hoof & Home app/.test(l.description)).map((l) => l.unitPrice)}`)
    .sort();

test('the app, its terms and the server agree on the price', { tag: '@server' }, async () => {
  const [app, terms] = ['plan.ts', 'policies.ts'].map((file) => readFileSync(path.join(APP, 'src/data', file), 'utf8'));
  const said = (name) => new RegExp(`export const ${name} = '?([\\d.-]+)`).exec(app)?.[1];
  const [server] = await sql(
    'select hh_price() as pence, hh_price_from()::text as start, hh_free_months() as months, hh_for_good()::text as ever',
  );
  same(
    [Number(said('MONTHLY_PRICE')) * 100, said('PRICE_FROM'), Number(said('REFERRAL_FREE_MONTHS')), said('FOR_GOOD')],
    [server.pence, server.start, server.months, server.ever],
    'the price, the day it starts, the free months, and what free for good is',
  );
  const from = new Date(said('PRICE_FROM'));
  const inWords = (day, parts) => day.toLocaleDateString('en-GB', { timeZone: 'UTC', ...parts });
  const date = (day) => inWords(day, { day: 'numeric', month: 'long', year: 'numeric' });
  const lastFree = new Date(from - 864e5);
  for (const promise of [
    `Yards that sign up by the end of ${inWords(lastFree, { weekday: 'long' })} ${date(lastFree)} can use Hoof & Home free, forever.`,
    `Yards that sign up from ${date(from)} pay £${said('MONTHLY_PRICE')} a month for the whole yard`,
  ])
    ok(terms.includes(promise), `The terms don’t say “${promise}”`);
});

/* ---------- Yards that were here before it started ---------- */

/** Makes this yard one of those, with payments open to the others. */
async function hereFirst({ prep, stripe, home }) {
  if (home) await stripe.on();
  await prep(({ yard }) => {
    yard.plan = NOT_PAYING;
    yard.subscription = { freeUntil: FOR_GOOD };
  });
}

test('a yard that was here before it started is free for good', async ({ api, date, go, see, gone, tap, db }) => {
  await hereFirst(api);
  for (const day of ['2027-01-01', '2027-01-02', '2029-06-15']) {
    await date(day);
    await go(PAGE);
    await see('Free for good');
    await see('Your yard was here before 2 January 2027, so it never pays. Neither do your staff or horse owners.');
    await gone(/£10|Set up payment|Pass it on|months free/);
    await go('/attention');
    await gone(/Hoof & Home payment/);
  }
  await go('/help?tab=FAQs');
  await tap(/^What does Hoof & Home cost\?/);
  await see(/^Nothing, for your yard\. It was here before 2 January 2027, so it’s free for good/);
  await gone(/How do I (stop paying|get free months)|promo code/);
  same(told(await db(), /£10|free for good|Hoof & Home payment/), [], 'and nobody is told anything about it');
});

test('so is one the server hasn’t marked, going by when it signed up', async ({ api, go, see, gone, db, home, prep }) => {
  // It marks them when 20270101000000_yard_plans.sql is run on it, which may be late.
  const signedUp = (at) =>
    home
      ? sql(`update public.yards set created_at = '${at}' where id = '${home.yard}'`)
      : prep(({ yard }) => void (yard.signedUp = at));
  await notPaying(api);
  await signedUp('2027-01-02T00:00:00+00:00');
  await go('/notifications');
  await see('Set up your Hoof & Home payment');
  await signedUp('2027-01-01T23:59:59+00:00');
  await go(PAGE);
  await see('Free for good');
  await gone(/£10|Set up payment/);
  await go('/attention');
  await gone(/Hoof & Home payment/);
  ok(
    (await db()).notifications.filter((n) => /Hoof & Home payment/.test(n.title)).every((n) => n.read),
    'and the bell stops asking',
  );
});

test(
  'signing up says what it costs, and in time it’s free for good',
  { tag: '@nobody' },
  async ({ api, date, go, tap, fill, see, arrive, page, home }) => {
    const signUp = async (yard, says) => {
      await go('/signup');
      await tap(/^I run a yard/, { role: 'radio' });
      await see(says);
      await fill('Your yard’s name', yard);
      await fill('Your name', 'Sam Elm');
      await fill('Email', `sam.${Math.random().toString(36).slice(2, 9)}@example.com`);
      await fill('Password', 'a good password');
      await tap('Create my yard');
      await arrive('/setup/yard');
      await page.waitForTimeout(500);
      if (home)
        return (await sql(`select settings -> 'subscription' as s from public.yards where settings ->> 'name' = '${yard}'`))[0].s;
      return page.evaluate(
        (name) =>
          Object.keys(localStorage)
            .filter((k) => k.startsWith('hoofandhome:yard:'))
            .map((k) => JSON.parse(localStorage.getItem(k)).yard)
            .find((y) => y.name === name).subscription,
        yard,
      );
    };
    const [early, late] = ['Early', 'Late'].map((x) => `${x} Farm ${Math.random().toString(36).slice(2, 7)}`);
    await date('2027-01-01');
    if (home) await api.stripe.on();
    const inTime = await signUp(
      early,
      'Free for good if you sign up before 2 January. From then it’s £10 a month for new yards.',
    );
    same(inTime, { freeUntil: FOR_GOOD }, 'in time');
    await go(PAGE);
    await see('Free for good');

    await page.evaluate(() => localStorage.clear());
    await date('2027-01-02');
    const after = await signUp(late, '£10 a month for your whole yard. You don’t need a card to sign up.');
    same(after ?? null, null, 'after that');
    await go(PAGE);
    await see(/^Pay by card: £10\.00 today/);
  },
);

test(
  'signing up on New Year’s Day, and only opening the email the day after, is in time',
  { tag: ['@server', '@nobody'] },
  async ({ date, go, tap, fill, see, arrive }) => {
    const email = `noel.needs-confirming.${Math.random().toString(36).slice(2, 9)}@example.com`;
    await date('2027-01-01');
    await go('/signup');
    await tap(/^I run a yard/, { role: 'radio' });
    await fill('Your yard’s name', 'Holly Farm');
    await fill('Your name', 'Noel Eve');
    await fill('Email', email);
    await fill('Password', 'a good password');
    await tap('Create my yard');
    await see('Check your email');
    await sql(`update auth.users set email_confirmed_at = now() where email = '${email}'`);

    await date('2027-01-02');
    await go('/login?confirmed=1');
    await fill('Email', email);
    await fill('Password', 'a good password');
    await tap('Log in', { exact: true });
    await see(/^Good .*, Noel/);
    await arrive('/yard');
    await go(PAGE);
    await see('Free for good');
  },
);

/* ---------- Paying ---------- */

test('setting it up: they’re told, they pay, and it says when they’ll next pay', async ({
  api,
  go,
  see,
  tap,
  gone,
  arrive,
  db,
  home,
}) => {
  await notPaying(api);
  await go('/notifications');
  await see('Set up your Hoof & Home payment');
  await go('/attention');
  await see('Set up your Hoof & Home payment');
  await tap('Set it up');
  await arrive(PAGE);
  await see('Not set up');
  await see(/^Pay by card: £10\.00 today, then the same each month/);
  if (home) {
    await tap('Set up payment');
    await tap('Leave Stripe');
    await see('Not set up');
  }
  await setUp(api);
  await see('All set up. Thank you');
  await see('Your next payment is on 5 Feb 2027.');
  await arrive(PAGE);
  await go('/attention');
  await gone(/Hoof & Home payment/);
  const { yard, notifications } = await db();
  const { on, state, since, next } = yard.plan;
  same([on, state, since, next], [true, 'paying', '2027-01-05', '2027-02-05'], 'as it’s kept');
  ok(
    notifications.filter((n) => /Hoof & Home payment/.test(n.title)).every((n) => n.read),
    'and the bell stops asking',
  );
});

test(
  'a payment that fails and is put right, then stopping, then starting again',
  { tag: '@server' },
  async ({ api, date, stripe, go, see, tap, db }) => {
    await notPaying(api);
    await go(PAGE);
    await setUp(api);

    await date('2027-02-05');
    await stripe.does('payment_fails');
    await go('/attention');
    await see('Your Hoof & Home payment didn’t go through');
    await tap('Put it right');
    await see('Payment failed');
    await tap('Put it right');
    await stripe.does('payment_works');
    await tap('Leave Stripe');
    await see('Your next payment is on 5 Mar 2027.');
    same(told(await db(), /didn’t go through/), ['u_yard'], 'told once');

    await tap('Manage payment');
    await stripe.does('they_stop');
    await tap('Leave Stripe');
    await see('Stopping');
    await see(/^You’ve stopped your payments, so they end on 5 Mar 2027/);

    await date('2027-03-05');
    await stripe.does('it_ends');
    await go('/attention');
    await see('Your Hoof & Home payments have stopped');
    await tap('Start again');
    await see('Your payments stopped on 5 Mar 2027. You can start again whenever you like.');
    await setUp(api, 'Start again');
    await see('Your next payment is on 5 Apr 2027.');
  },
);

test(
  'a promotion code: nothing to pay or to share while it lasts',
  { tag: '@server' },
  async ({ api, date, stripe, prep, go, see, gone, tap }) => {
    const invoice = async (month) => {
      await go('/invoice/new?ownerId=u_james');
      await tap(month, { role: 'tab', exact: true });
      await see(`Full livery, ${month}`);
    };
    await notPaying(api);
    await prep(({ yard }) => void (yard.shareFee = true));
    await go(PAGE);
    await tap('Set up payment');
    await tap('Use a code');
    await see('All set up. Thank you');
    await see('Free for now');
    await see('This month is free. The next one starts on 5 Feb 2027.');
    await see(/once your own payments have started/);
    await invoice('January');
    await gone('Their share for January');

    await date('2027-02-05');
    await stripe.does('payment_works');
    await go(PAGE);
    await see('Your next payment is on 5 Mar 2027.');
    await invoice('February');
    await see('Their share for February');
    await invoice('January');
    await gone('Their share for January');
  },
);

test(
  'on an iPhone’s home screen, Stripe opens on top of the app',
  { tag: '@server' },
  async ({ api, go, see, tap, page, context, home }) => {
    await notPaying(api);
    await go(PAGE);
    // The app stays just as it is underneath, which is also what happens when a page turns out to be nothing.
    await context.route(/^https:\/\/checkout\.stripe\.com\//, (r) => r.fulfill({ status: 204 }));
    await tap('Set up payment');
    await page.waitForTimeout(5500);
    await page.getByRole('button', { name: 'Set up payment', disabled: false }).waitFor();
    const [{ id }] = await sql(`select session_id as id from public.yard_plans where yard_id = '${home.yard}'`);
    await api.stripe.finish(id);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await see('Your next payment is on 5 Feb 2027.');
  },
);

test(
  'after paying, someone who isn’t signed in there is told they can close it',
  { tag: '@nobody' },
  async ({ go, see, tap, arrive }) => {
    await go('/paid');
    await see(/You can close this page and go back to Hoof & Home/);
    await tap('Log in here instead');
    await arrive('/login');
  },
);

test(
  'removing the yard stops its payments, and keeping it starts them again',
  { tag: '@server' },
  async ({ api, go, see, tap, home }) => {
    const stopping = async () => {
      const [{ at }] = await sql(
        `select data ->> 'cancel_at' as at from stripe.things where kind = 'subscriptions' and data -> 'metadata' ->> 'yard_id' = '${home.yard}'`,
      );
      return !!at;
    };
    await notPaying(api);
    await go(PAGE);
    await setUp(api);
    await go('/yard-settings?tab=Your%20data');
    await see(/Your payments to Hoof & Home stop too\./);
    await tap('Remove yard from app');
    await tap('Yes, remove Willowbrook Farm');
    await see('Removal confirmed');
    await go(PAGE);
    await see('Stopping');
    same(await stopping(), true, 'stopped at Stripe');
    await go('/yard-settings?tab=Your%20data');
    await tap('Keep Willowbrook Farm');
    await go(PAGE);
    await see('Your next payment is on 5 Feb 2027.');
    same(await stopping(), false, 'and going again');
  },
);

test('nobody else at the yard hears about it', { tag: '@staff' }, async ({ api, go, gone, as, text }) => {
  await notPaying(api);
  for (const url of ['/yard', '/attention', '/notifications', '/help']) {
    await go(url);
    await gone(/£10 a month|Hoof & Home payment/);
  }
  await as('u_olivia', '/owner');
  for (const url of ['/owner', '/owner/account', '/notifications']) {
    await go(url);
    await gone(/£10 a month|Hoof & Home payment/);
  }
  ok((await text()).length > 60, 'there’s a page');
});

test(
  'a server that has never heard of paying',
  { tag: ['@server', '@errors-expected'] },
  async ({ date, go, see, gone, context, home }) => {
    // As the live one is until 20270101000000_yard_plans.sql has been run on it.
    await context.route('**/rest/v1/rpc/{yard_plan,pay_for_yard,manage_yard_plan}', (r) =>
      r.fulfill({
        status: 404,
        headers: { 'access-control-allow-origin': '*' },
        json: { code: 'PGRST202', message: 'Could not find the function in the schema cache' },
      }),
    );
    await date('2027-01-05');
    await go(PAGE);
    await see('Opening soon');
    await see('Payments aren’t open yet, so there’s nothing to do. You’ll be told when they are.');
    await go('/attention');
    await gone(/Hoof & Home payment/);
    await go('/yard');
    await see('Willowbrook Farm');
    // It doesn't know which yards are free for good either, but the app does.
    await sql(`update public.yards set created_at = '2026-12-20' where id = '${home.yard}'`);
    await go(PAGE);
    await see('Free for good');
    await gone('Opening soon');
  },
);

/* ---------- Telling another yard ---------- */

test('free months, and who they’re for', async ({ api, date, prep, go, see, home, stripe }) => {
  await date('2027-02-10');
  if (home) await stripe.on();
  await prep(({ yard }) => {
    yard.plan = NOT_PAYING;
    yard.subscription = {
      freeUntil: '2027-06-01',
      referrals: [
        { yardId: 'y_a', name: 'Ashdown Farm', date: '2027-01-20' },
        { yardId: 'y_b', name: 'Birch Livery', date: '2027-02-01', waiting: true },
      ],
    };
  });
  await go(PAGE);
  await see('You’ve earned free months, so there’s nothing to pay until 1 Jun 2027.');
  await see('Get 3 months free');
  await see('+3 months');
  await see('Not paying yet');
  // They can put their card in early, and pay when the months are over.
  await setUp(api);
  await see('Your next payment is on 1 Jun 2027.');
});

test('a yard that uses another’s code earns it 3 months once it pays', async ({
  api,
  go,
  see,
  tap,
  fill,
  oakfield,
  page,
  home,
}) => {
  await notPaying(api);
  const theirs = await oakfield();
  const oakfields = async () => {
    if (home) return (await sql(`select settings -> 'subscription' as s from public.yards where id = '${theirs.id}'`))[0].s;
    return page.evaluate(() => JSON.parse(localStorage.getItem('hoofandhome:yard:y_oakfield')).yard.subscription);
  };
  await go(PAGE);
  await tap(/^Enter a code/, { role: 'link' });
  await fill('Code', theirs.referral);
  await tap('Use this code');
  await see('Thanks! Oakfield Livery gets 3 months free when you make your first payment.');
  await see('Oakfield Livery told you about Hoof & Home');
  await page.waitForTimeout(500);
  const before = await oakfields();
  same([before.freeUntil, before.referrals[0].waiting], [undefined, true], 'not yet');
  await setUp(api);
  await page.waitForTimeout(500);
  const after = await oakfields();
  same([after.freeUntil, after.referrals[0].waiting], ['2027-04-05', undefined], 'and now they have');
});

/* ---------- Passing it on ---------- */

test('sharing it: each owner’s share goes on with their livery, and can be taken off', async ({
  api,
  date,
  stripe,
  prep,
  go,
  see,
  gone,
  tap,
  db,
  home,
  page,
}) => {
  await date('2027-01-05');
  if (home) {
    await stripe.on();
    await go(PAGE);
    await setUp(api);
  } else await prep((yard) => void (yard.yard.plan = PAYING));
  await date('2027-02-10');
  await go('/invoice/new?ownerId=u_james');
  await gone('Hoof & Home app');
  await go(PAGE);
  await see('£3.33 each a month, for the 3 owners with horses here');
  await page.getByRole('switch', { name: /^Share it between your horse owners/ }).click();
  await see(/as “Hoof & Home app”\. You can take it off any invoice\./);
  same((await db()).yard.shareFee, true, 'kept');

  await go('/invoice/new?ownerId=u_james');
  await tap('February', { role: 'tab', exact: true });
  await see('Their share for February');
  await tap(/^Send · £\d+\.33$/);
  await see('Hoof & Home app (Feb)');
  await go('/invoice/new?ownerId=u_sophie');
  await tap('February', { role: 'tab', exact: true });
  await page.getByRole('checkbox', { name: /^Hoof & Home app/ }).click();
  await tap(/^Send · £\d+\.00$/);
  await see('Sent to Sophie');
  same(shares(added(await db())), ['u_james: 3.33', 'u_sophie: '], 'on one, and off the other');
});

test('sharing it when everyone’s invoiced: never more than the yard pays, and once a month', async ({
  api,
  date,
  stripe,
  prep,
  go,
  see,
  gone,
  tap,
  db,
  home,
}) => {
  await date('2027-01-05');
  if (home) {
    await stripe.on();
    await go(PAGE);
    await setUp(api);
  }
  await prep(({ yard }) => {
    yard.shareFee = true;
    if (!home) yard.plan = PAYING;
  });
  await date('2027-02-10');
  await go('/invoice/run');
  await tap('February', { role: 'tab', exact: true });
  await tap(/Send 3/);
  await tap('Send', { exact: true });
  await see('3 invoices sent');
  same(shares(added(await db())), ['u_james: 3.33', 'u_olivia: 3.33', 'u_sophie: 3.33'], 'a third each');
  await go('/invoice/new?ownerId=u_james');
  await tap('February', { role: 'tab', exact: true });
  await gone('Their share for February');
});

/* ---------- Hoof & Home's own page ---------- */

test(
  'the admin page says who’s paying, and what’s to be done first',
  { tag: '@server' },
  async ({ api, date, stripe, prep, go, see, gone, tap, home, page }) => {
    await sql(`insert into public.app_admins (user_id) values ('${home.map.u_yard}') on conflict do nothing`);
    const farm = `Farm ${home.yard}`;
    await prep(({ yard }) => void (yard.name = farm));
    await date('2027-01-05');
    await go('/admin');
    await see('Yards can’t pay yet');
    await gone(/yards paying$/);

    // Stripe's test key is for trying it out with, so it's only for admins.
    await stripe.on('sk_test_tests');
    await go('/admin');
    await see('Only admins can try paying');
    await go(PAGE);
    await setUp(api);
    const says = async (pill) => {
      await go('/admin');
      await see(/^\d+ of \d+ yards paying$/);
      await tap('Yards', { role: 'tab', exact: true });
      await page.getByPlaceholder('Search yards or owners').fill(farm);
      await see(pill);
    };
    await says('Paying');
    await stripe.does('code_makes_it_free');
    await says('Free this month');
    await see(/\d+ free this month/);
    await stripe.does('payment_fails');
    await says('Payment failed');
    await see(/\d+ failed payment/);
    await stripe.on('pk_live_tests');
    await go('/admin');
    await see('That isn’t the right key');

    await stripe.on();
    await says('Not set up');
    await sql(`update public.yards set created_at = '2026-12-20' where id = '${home.yard}'`);
    await says('Free for good');
    await see(/\d+ free for good/);
  },
);
