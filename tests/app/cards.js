// Horse owners paying by card, into the yard's own account with Stripe: setting it up, paying, refunds, disputes, and that
// nobody can be charged twice, pay the wrong amount or make a payment up. The functions and the database are the real ones.
// Stripe is a stand-in (support/connect.js), so these can't say that Stripe itself agrees: that takes its test mode.
const { test, ok, same, sql, call } = require('../support/helpers');
const { CONNECT, SERVER } = require('../support/places');

const PAYMENTS = '/yard-settings?tab=Payments';
const OWED = 87200; // the sample's invoice i2, which is Olivia's: £520 + £340 + 6 × £2

/** Something happens at Stripe (forTests, in support/connect.js). */
async function stripe(what, about = {}) {
  const r = await fetch(`http://127.0.0.1:${CONNECT}/test/${what}`, { method: 'POST', body: JSON.stringify(about) });
  const answer = await r.json();
  if (!r.ok) throw new Error(answer.error.message);
  return answer;
}
const one = async (text) => (await sql(text))[0];
/** Its yard belongs to an admin, so it can try cards. */
const letIn = (home) => sql(`insert into public.app_admins (user_id) values ('${home.map.u_yard}') on conflict do nothing`);
/** Whether the yard is one of those that are free for good, whatever day these are run. */
const freeForGood = (home, free) =>
  sql(`update public.yards set settings = jsonb_set(settings, '{subscription}',
    coalesce(settings -> 'subscription', '{}') || '{"freeUntil": ${free ? '"9999-12-31"' : 'null'}}') where id = '${home.yard}'`);
/** The yard has been through Stripe's pages, and can be paid. */
async function ready(home, { free = false } = {}) {
  await letIn(home);
  await freeForGood(home, free);
  const made = await ask(home, 'u_yard', 'connect-onboard', {});
  ok(made.url?.startsWith('https://connect.stripe.com/'), `an address to set it up at: ${JSON.stringify(made)}`);
  const { account_id: account } = await one(`select account_id from public.card_accounts where yard_id = '${home.yard}'`);
  same(await stripe('account', { id: account, status: 'active', due: false }), 200, 'Stripe’s message was taken');
  return account;
}
/** Asks one of the functions as somebody, as the app does. */
async function ask(home, who, what, given) {
  const { access_token: token } = await (await fetch(`http://127.0.0.1:${SERVER}/test/session?user=${home.map[who]}`)).json();
  const r = await fetch(`http://127.0.0.1:${SERVER}/functions/v1/${what}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ yard: home.yard, ...given }),
  });
  return r.json();
}
const goToPay = async (home, invoice = 'i2', who = 'u_olivia') => ask(home, who, 'pay-invoice', { invoice });
const pageIn = (answer) => {
  ok(answer.url, `a page to pay on, not ${JSON.stringify(answer)}`);
  return answer.url.split('/').pop();
};
/** The yard as the server has it, for tests that don't open a page. */
const yardAt = (home) => call(`db?yard=${home.yard}`);
const paidFor = (yard, invoice = 'i2') => yard.payments.filter((p) => p.invoiceId === invoice).map((p) => [p.method, p.amount]);
const told = (yard, who, words) => yard.notifications.filter((n) => n.userId === who && words.test(`${n.title} ${n.body}`)).length;

test('a yard sets up card payments, on the terms agreed with Stripe', { tag: '@server' }, async ({ go, tap, see, gone, home, page, context, db }) => {
  await go(PAYMENTS);
  await gone('Card payments');
  await letIn(home);
  await freeForGood(home, false);
  await context.route('https://connect.stripe.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe asks who you are</h1>' }));
  await go(PAYMENTS);
  await see('you pay 1% of each card payment to Hoof & Home');
  await page.getByRole('button', { name: 'Set up card payments' }).click();
  await see('Stripe asks who you are');

  const asked = (await stripe('asked')).filter((a) => a.what === 'POST /v2/core/accounts' && a.fields.metadata.yard_id === home.yard);
  same(asked.length, 1, 'accounts made');
  const { fields: f, version } = asked[0];
  same(version, '2026-12-16.endive', 'the version of Stripe');
  same([f.dashboard, f.defaults.responsibilities, Object.keys(f.configuration).sort(), f.identity.country],
    ['full', { fees_collector: 'stripe', losses_collector: 'stripe' }, ['customer', 'merchant'], 'gb'], 'the terms');
  ok(!('type' in f), 'none of the old kinds of account');

  // Coming back isn't the same as having finished.
  await go(`${PAYMENTS}&cards=back`);
  await see('Stripe needs a few more details before');
  const { account_id: account } = await one(`select account_id from public.card_accounts where yard_id = '${home.yard}'`);
  ok(/bank transfer|doesn’t take|can’t take/.test((await goToPay(home)).problem), 'nobody can pay yet');
  await stripe('account', { id: account, status: 'active', due: false });
  await go(PAYMENTS);
  await see('Your horse owners can pay their invoices by card');
  await see('£132.50');
  same(told(await db(), 'u_yard', /You can take card payments/), 1, 'the yard was told once');

  // An address that has run out leads to a new one, for the same account.
  await stripe('account', { id: account, status: 'restricted', due: true });
  await go(`${PAYMENTS}&cards=again`).catch(() => {});
  await see('Stripe asks who you are');
  const links = (await stripe('asked')).filter((a) => a.what === 'POST /v2/core/account_links' && a.fields.account === account);
  same(links.length, 2, 'addresses made');
  same(told(await db(), 'u_yard', /Card payments have stopped/), 1, 'the yard was told it had stopped');
});

test('an owner pays by card, and it’s put down by itself', { tag: ['@olivia', '@server'] }, async ({ go, tap, see, gone, home, page, context, db }) => {
  const account = await ready(home);
  await context.route('https://checkout.stripe.com/**', async (route) => {
    const thing = await stripe('thing', { id: route.request().url().split('/').pop() });
    await route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<button onclick="location.href='${thing.fields.success_url}'">Pay £872</button>` });
  });
  await go('/invoice/i2');
  await tap(/^Pay £872/);
  await page.getByRole('button', { name: /by card/ }).click();
  await page.getByRole('button', { name: 'Pay £872', exact: true }).waitFor();
  const session = page.url().split('/').pop();
  const { on, fields: f } = await stripe('thing', { id: session });
  same(on, account, 'whose account it’s paid into');
  same([f.line_items[0].price_data.unit_amount, f.line_items[0].price_data.currency, f.payment_intent_data.application_fee_amount],
    ['87200', 'gbp', '872'], 'the amount, and Hoof & Home’s 1%');
  ok(!('on_behalf_of' in f.payment_intent_data) && !('transfer_data' in f.payment_intent_data), 'it’s a direct charge');

  // Back before Stripe has said anything: that isn't proof.
  await page.getByRole('button', { name: 'Pay £872', exact: true }).click();
  await see('Your payment is going through');
  same(paidFor(await db()), [], 'nothing’s put down yet');
  const { said } = await stripe('pay', { id: session, times: 3 });
  same(said, [200, 200, 200], 'Stripe says so three times');
  await gone('Your payment is going through', { timeout: 6000 });
  const yard = await db();
  same(paidFor(yard), [['Card', 872]], 'one payment');
  same([told(yard, 'u_yard', /Olivia.* paid /), told(yard, 'u_olivia', /Payment received/)], [1, 1], 'each told once');
  same(await goToPay(home), { problem: 'That invoice is paid already.' }, 'paying again');
});

test('one page to pay on, however many ask for it, and a new one if the amount changes', { tag: '@server' }, async ({ home, prep }) => {
  await ready(home);
  const pages = await Promise.all([goToPay(home), goToPay(home), goToPay(home)]);
  const first = pageIn(pages[0]);
  same(new Set(pages.map(pageIn)).size, 1, 'pages');
  await prep((yard) => {
    yard.invoices.find((i) => i.id === 'i2').lines.push({ id: 'more', description: 'Hay', qty: 1, unitPrice: 8.35 });
  });
  const second = pageIn(await goToPay(home));
  const [was, now] = [await stripe('thing', { id: first }), await stripe('thing', { id: second })];
  same([was.status, now.status], ['expired', 'open'], 'the first page and the second');
  same([now.fields.line_items[0].price_data.unit_amount, now.fields.payment_intent_data.application_fee_amount], ['88035', '880'], 'the new amount and share');

  // Paid, but Stripe's message is lost: going to pay again finds out, and doesn't charge again.
  await stripe('pay', { id: second, quiet: true });
  same(await goToPay(home), { done: true }, 'it’s paid');
  same(paidFor(await yardAt(home)), [['Card', 880.35]], 'one payment');
});

test('a yard that’s free for good gives Hoof & Home nothing', { tag: '@server' }, async ({ home, go, see, gone }) => {
  await letIn(home);
  await freeForGood(home, true);
  await go(PAYMENTS);
  await see('Hoof & Home takes nothing, as your yard is free for good');
  await gone('you pay 1%');
  await ask(home, 'u_yard', 'connect-onboard', {});
  await go(PAYMENTS);
  await see('Stripe needs a few more details before');
  await see('Hoof & Home takes nothing, as your yard is free for good');
  await ready(home, { free: true });
  const session = pageIn(await goToPay(home));
  const { fields: f } = await stripe('thing', { id: session });
  same(f.line_items[0].price_data.unit_amount, String(OWED), 'the amount');
  ok(!('application_fee_amount' in f.payment_intent_data), 'no share is asked for');
  await stripe('pay', { id: session });
  same(paidFor(await yardAt(home)), [['Card', 872]], 'it’s paid all the same');
});

test('part of an invoice paid already leaves the rest', { tag: '@server' }, async ({ home }) => {
  await ready(home);
  const session = pageIn(await goToPay(home, 'i3', 'u_james'));
  same((await stripe('thing', { id: session })).fields.line_items[0].price_data.unit_amount, '32000', '£520 less £200');
  await stripe('pay', { id: session });
  same(paidFor(await yardAt(home), 'i3').map(([, n]) => n).sort(), [200, 320], 'payments');
});

test('a card that’s turned down can be tried again', { tag: '@server' }, async ({ home }) => {
  await ready(home);
  const first = pageIn(await goToPay(home));
  await stripe('fail', { id: first });
  same(pageIn(await goToPay(home)), first, 'the same page');
  await stripe('fail', { id: first, finished: true });
  const yard = await yardAt(home);
  same([paidFor(yard).length, told(yard, 'u_olivia', /didn’t go through/)], [0, 1], 'nothing paid, and Olivia told');
  ok(pageIn(await goToPay(home)) !== first, 'a new page');
});

test('refunds, disputes and payouts that fail', { tag: '@server' }, async ({ home, go, see }) => {
  const account = await ready(home);
  const { intent } = await stripe('pay', { id: pageIn(await goToPay(home)) });
  same(await stripe('refund', { id: intent, amount: 7200 }), 200, 'part of it back');
  same(await stripe('refund', { id: intent, amount: OWED - 7200 }), 200, 'the rest');
  same(await stripe('dispute', { id: intent }), [200, 200], 'a dispute, said twice');
  same(await stripe('payout', { id: account }), 200, 'a payout');
  const yard = await yardAt(home);
  same(paidFor(yard).map(([, n]) => n).sort((a, b) => a - b), [-800, -72, 872], 'the payment and refunds');
  same([told(yard, 'u_olivia', /refunded/), told(yard, 'u_yard', /being disputed/), told(yard, 'u_yard', /couldn’t reach your bank/)], [2, 1, 1], 'who was told');
  await go('/invoice/i2');
  await see('Card refund');
});

test('nobody can pay for someone else, or make a payment up', { tag: ['@server', '@refusals-expected'] }, async ({ home, oakfield, go }) => {
  await ready(home);
  await go('/yard');
  for (const who of ['u_james', 'u_staff', 'u_yard']) ok((await goToPay(home, 'i2', who)).problem, `${who} can’t pay Olivia’s`);
  ok((await ask(home, 'u_olivia', 'connect-onboard', {})).problem, 'a horse owner can’t set it up');
  same(await ask(home, 'u_olivia', 'connect-status', {}), { on: false }, 'or see the yard’s money');
  const { id: elsewhere } = await oakfield();
  ok((await ask(home, 'u_yard', 'connect-onboard', { yard: elsewhere })).problem, 'or another yard’s');

  pageIn(await goToPay(home));
  const { id: payment } = await one(`select id from public.card_payments where yard_id = '${home.yard}'`);
  // Another yard writes this payment's name on one in its own account.
  await sql(`insert into public.card_accounts (yard_id, account_id) values ('${elsewhere}', 'acct_other${home.yard}')`);
  same(await stripe('forge', { on: `acct_other${home.yard}`, payment, amount: OWED }), 200, 'the message was read');
  same(paidFor(await yardAt(home)), [], 'it isn’t taken for one');

  // The yard owner can't make up, change or take off a card payment in the app.
  const as = async (who, text) => {
    await sql(`do $$ begin perform set_config('request.jwt.claims', '{"sub":"${home.map[who]}","role":"authenticated"}', true);
      set local role authenticated; ${text} end $$`);
  };
  const refused = (who, text) => as(who, text).then(() => false, () => true);
  const made = `insert into public.records (yard_id, kind, id, data) values ('${home.yard}', 'payments', 'pay_x', '{"ownerId":"${home.map.u_olivia}","amount":872,"invoiceId":"i2","stripe":"pi_x"}');`;
  ok(await refused('u_yard', made), 'made up');
  await stripe('pay', { id: (await one(`select session_id from public.card_payments where id = '${payment}'`)).session_id });
  ok(await refused('u_yard', `delete from public.records where yard_id = '${home.yard}' and id = 'pay_${payment}';`), 'taken off');
  ok(await refused('u_yard', `update public.records set data = data || '{"amount":1}' where yard_id = '${home.yard}' and id = 'pay_${payment}';`), 'changed');
  ok(await refused('u_yard', 'perform 1 from public.card_payments;'), 'read');
  ok(await refused('u_olivia', `perform public.card_payment_is('${payment}', 'a', 'b', 1, 0);`), 'said to be paid');
  same(paidFor(await yardAt(home)), [['Card', 872]], 'it’s as it was');
});

test('only Stripe is believed', { tag: '@server' }, async ({ home }) => {
  const account = await ready(home);
  const event = (more) => ({ id: `evt_${home.yard}`, object: 'event', type: 'payout.failed', account, api_version: '2026-12-16.endive',
    livemode: false, data: { object: { id: 'po_x', object: 'payout', amount: 1 } }, ...more });
  same(await stripe('say', { about: 'payments', event: event(), secret: 'whsec_wrong' }), 400, 'the wrong secret');
  same(await stripe('say', { about: 'payments', event: event(), at: Date.now() - 3600_000 }), 400, 'an old message, sent again');
  same(await stripe('say', { about: 'accounts', event: event() }), 400, 'the other kind’s secret');
  const count = async () => (await one(`select payout_failed from public.card_accounts where yard_id = '${home.yard}'`)).payout_failed;
  same(await count(), null, 'none of them did anything');
  same(await stripe('say', { about: 'payments', event: event({ livemode: true }) }), 200, 'real money, which is left alone');
  same(await count(), null, 'and does nothing');
});

test('yards that aren’t an admin’s have none of it', { tag: ['@olivia', '@server'] }, async ({ home, go, tap, gone }) => {
  ok(/aren’t open yet/.test((await ask(home, 'u_yard', 'connect-onboard', {})).problem), 'it can’t be set up');
  await go('/invoice/i2');
  await tap(/^Pay £872/);
  await gone('by card');
});
