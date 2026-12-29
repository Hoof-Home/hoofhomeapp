// What a yard pays Hoof & Home: setting it up, what's said when a payment fails or stops, free months for telling another
// yard, and sharing it between the horse owners. On the server Stripe is a stand-in, and no money goes anywhere.
const { readFileSync } = require('fs');
const path = require('path');
const { test, ok, same, sql } = require('../support/helpers');
const { APP } = require('../support/places');

// In turn, as the admin page has the server ask Stripe about every yard at once.
test.describe.configure({ mode: 'default' });

const PAGE = '/yard-settings?tab=Subscription';
const NOT_PAYING = { on: true };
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

test('the app and the server agree on the price', { tag: '@server' }, async () => {
  const app = readFileSync(path.join(APP, 'src/data/plan.ts'), 'utf8');
  const said = (name) => new RegExp(`export const ${name} = '?([\\d.-]+)`).exec(app)?.[1];
  const [server] = await sql('select hh_price() as pence, hh_price_from()::text as start, hh_free_months() as months');
  same(
    [Number(said('MONTHLY_PRICE')) * 100, said('PRICE_FROM'), Number(said('REFERRAL_FREE_MONTHS'))],
    [server.pence, server.start, server.months],
    'the price, the day it starts, and the free months',
  );
});

/* ---------- Before it starts ---------- */

test('before it starts: what it will cost, and nothing to do yet', async ({
  api,
  date,
  stripe,
  prep,
  go,
  see,
  gone,
  db,
  as,
  home,
}) => {
  await date('2026-12-15');
  if (home) await stripe.on();
  else await prep((yard) => void (yard.yard.plan = NOT_PAYING));
  await go(PAGE);
  await see('£10 a month');
  await see('Free for now');
  await see(/^Free until 1 January\. There’s nothing to do yet/);
  await gone(/^Set up payment/);
  await go('/notifications');
  await see('Hoof & Home is £10 a month from 1 January');
  await go('/attention');
  await gone(/Hoof & Home payment/);
  await api.go('/yard');
  same(told(await db(), /£10 a month/), ['u_yard'], 'only the yard owner is told, and only once');
  await as('u_olivia', '/notifications');
  await gone(/a month from/);
});

test('signing up says what it costs', { tag: '@nobody' }, async ({ date, go, tap, see }) => {
  await date('2026-12-15');
  await go('/signup');
  await tap(/^I run a yard/, { role: 'radio' });
  await see('£10 a month for your whole yard from 1 January. Free until then.');
  await date('2027-01-05');
  await go('/signup');
  await tap(/^I run a yard/, { role: 'radio' });
  await see('£10 a month for your whole yard. You don’t need a card to sign up.');
});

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
  async ({ date, go, see, gone, context }) => {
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
  },
);
