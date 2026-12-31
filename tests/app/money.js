// Invoices and payments: nothing billed twice, nothing forgotten, and everyone told what they should be.
const { test, ok, same, day } = require('../support/helpers');

// The sample's last invoices went out two weeks ago, for the livery of the month that was then. So in the second half of a
// month, this month's is billed already and it's next month's that hasn't been.
const BILLED = day(-14).slice(0, 7) === day(0).slice(0, 7);
const month = (n) =>
  new Date(new Date().getFullYear(), new Date().getMonth() + n, 1).toLocaleDateString('en-GB', { month: 'long' });
const TO_BILL = month(BILLED ? 1 : 0);
const chooseMonth = ({ tap }, name = TO_BILL) => tap(name, { role: 'tab', exact: true });

/** The sample's booked lesson is still to come, and only counts once it's been: this makes that today. */
const lessonToday = (yard) => {
  yard.lessons.find((l) => l.booking?.ownerId === 'u_olivia' && !l.booking.invoiced).date = day(0);
};
/** Invoices that weren't in the sample. */
const added = (yard) => yard.invoices.filter((i) => !/^(i[1-4]|i_10\d\d)$/.test(i.id));
const total = (invoice) => invoice.lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
const paid = (yard, id) => yard.payments.filter((p) => p.invoiceId === id).reduce((sum, p) => sum + p.amount, 0);
const told = (yard, who, words) => yard.notifications.some((n) => n.userId === who && words.test(`${n.title} ${n.body}`));
/** How many of someone's lessons, and of the extras they've asked for, are on an invoice. */
const lessonsBilled = (yard, who) => yard.lessons.filter((l) => l.booking?.ownerId === who && l.booking.invoiced).length;
const extrasBilled = (yard, who) => yard.serviceRequests.filter((r) => r.ownerId === who && r.invoiced).length;

/* ---------- One invoice ---------- */

test('new invoice bills only what is ticked', async ({ api, prep, go, tap, page, db, see, gone }) => {
  await prep(lessonToday);
  await go('/invoice/new?ownerId=u_olivia');
  await chooseMonth(api);
  await page.getByRole('checkbox', { name: /Bag of shavings/ }).click();
  await tap(/Send · £905/);
  await see('Sent to Olivia');
  const yard = await db();
  const [invoice] = added(yard);
  same(total(invoice), 905, 'total');
  same([extrasBilled(yard, 'u_olivia'), lessonsBilled(yard, 'u_olivia')], [1, 1], 'extras and lessons marked as billed');
  ok(
    yard.notifications.some((n) => n.userId === 'u_olivia' && /invoice/.test(n.title) && n.href?.includes(invoice.id)),
    'Olivia was told',
  );
  await go('/invoice/new?ownerId=u_olivia');
  await see('4 × Bag of shavings');
  await gone('Hold for farrier or vet');
});

test('changing who it’s for never marks the first person', async ({ api, go, tap, db, see }) => {
  await go('/invoice/new?ownerId=u_olivia');
  await see('Lesson, 30 min');
  await tap('Change');
  await tap(/James Carter/, { role: 'link' });
  await chooseMonth(api);
  await see('Bale of hay');
  await tap(/Send · £554/);
  await see('Sent to James');
  const yard = await db();
  same(added(yard)[0].ownerId, 'u_james', 'invoice for James');
  same([lessonsBilled(yard, 'u_olivia'), extrasBilled(yard, 'u_olivia')], [0, 0], 'Olivia’s left alone');
  same(extrasBilled(yard, 'u_james'), 2, 'James’s extras marked');
});

test('taking an extra off asks, and frees it to bill later', async ({ api, go, tap, db, see }) => {
  await go('/invoice/new?ownerId=u_olivia');
  await chooseMonth(api);
  await tap('Save draft');
  await see('Not sent yet');
  await tap('Edit', { exact: true });
  await tap(/^Take off.*shavings/);
  await tap('Save changes');
  await see('Bill it another time?');
  await tap('Yes, bill it later');
  const extras = (await db()).serviceRequests.filter((r) => r.ownerId === 'u_olivia' && r.status === 'Done');
  same(
    extras.map((r) => !!r.invoiced),
    [false],
    'shavings free again',
  );
  await go('/invoice/new?ownerId=u_olivia');
  await see('4 × Bag of shavings');
});

test('taking a lesson off without billing later keeps it off', async ({ api, prep, go, tap, db, see }) => {
  await prep(lessonToday);
  await go('/invoice/new?ownerId=u_olivia');
  await chooseMonth(api);
  await tap(/Send · £941/);
  await see('Record a payment');
  await tap('More for this invoice');
  await tap(/Edit invoice/);
  await tap(/^Take off.*Lesson/);
  await tap('Save changes');
  await tap(/No, don’t charge for it/);
  const yard = await db();
  same(lessonsBilled(yard, 'u_olivia'), 1, 'lesson stays marked');
  same(total(added(yard)[0]), 906, 'new total');
  ok(told(yard, 'u_olivia', /updated/i), 'Olivia told it changed');
});

test('an invoice from 2026 doesn’t show the set-up fee and the same off it, and can still be changed', async ({
  prep,
  go,
  tap,
  fill,
  db,
  see,
  gone,
}) => {
  const fee = { id: 'l_fee', description: 'Hoof & Home setup', qty: 1, unitPrice: 2 };
  const off = { id: 'l_off', description: 'Hoof & Home setup — 100% off for now', qty: 1, unitPrice: -2 };
  await prep((yard) => void yard.invoices.find((i) => i.id === 'i3').lines.push(fee, off));
  const now = async () => {
    const { lines } = (await db()).invoices.find((i) => i.id === 'i3');
    return lines.map((l) => l.unitPrice);
  };
  await go('/invoice/i3');
  await see(/Full livery — Monty/);
  await gone(/Hoof & Home setup/);
  await see('Left to pay of £520.00');
  await tap('More for this invoice');
  await tap(/Edit invoice/);
  await gone(/Hoof & Home setup/);
  await tap('Something else');
  await fill('What’s it for?', 'Broken fence rail');
  await fill('Price', '40');
  await tap(/^Add it/);
  await tap('Save changes');
  await see('Saved');
  await see('Left to pay of £560.00');
  same(await now(), [520, 40], 'they’re gone, and the total is right');
});

test('a set-up fee that was never taken off still shows', async ({ prep, go, see }) => {
  const fee = { id: 'l_fee', description: 'Hoof & Home setup', qty: 1, unitPrice: 2 };
  await prep((yard) => void yard.invoices.find((i) => i.id === 'i3').lines.push(fee));
  await go('/invoice/i3');
  await see('Hoof & Home setup');
  await see('Left to pay of £522.00');
});

test('money off comes off', async ({ api, prep, go, tap, fill, db, see }) => {
  // On a Saturday she has a lesson to pay for too.
  await prep((yard) => {
    for (const l of yard.lessons) if (l.booking?.ownerId === 'u_sophie') delete l.booking;
  });
  await go('/invoice/new?ownerId=u_sophie');
  await chooseMonth(api);
  await tap('Something else');
  await tap('Money off', { role: 'tab' });
  await fill('What’s it for?', 'Sorry about the gate');
  await fill('Amount off', '15');
  await tap(/^Add it/);
  await tap(/Send · £165/);
  await see('Sent to Sophie');
  const [invoice] = added(await db());
  ok(
    invoice.lines.some((l) => l.qty * l.unitPrice === -15),
    JSON.stringify(invoice.lines),
  );
});

/* ---------- Everyone's at once ---------- */

test('livery billed by hand is never billed twice', async ({ api, prep, go, tap, db, see, text, page }) => {
  await prep(lessonToday);
  await go('/invoice/new?ownerId=u_olivia');
  await chooseMonth(api);
  await page.getByRole('checkbox', { name: /^Pip/ }).click();
  await tap(/Send · £601/);
  await see('Sent to Olivia');
  await go('/invoice/run');
  await chooseMonth(api);
  await tap(/Olivia Bennett/);
  const said = await text();
  ok(!/Bramble · Full livery/.test(said), 'Bramble left out');
  ok(/Pip · Part livery/.test(said), 'Pip still to bill');
  await tap(/Send 3/);
  await tap('Send', { exact: true });
  await see('3 invoices sent');
  const bramble = added(await db())
    .flatMap((i) => i.lines)
    .filter((l) => l.description.includes(`Bramble (${TO_BILL.slice(0, 3)}`));
  same(bramble.length, 1, `times Bramble’s livery for ${TO_BILL} was billed`);
});

test('a one-off charge never takes next month’s livery with it', async ({ api, go, tap, fill, page, db, see }) => {
  if (!BILLED) {
    await go('/invoice/run');
    await tap(/Send 3/);
    await tap('Send', { exact: true });
    await see('3 invoices sent');
  }
  await go('/invoice/new?ownerId=u_sophie');
  const before = added(await db()).length;
  await see(/^Already on WB-/);
  ok(!(await page.getByRole('checkbox', { name: /^Duchess, Already on/ }).isChecked()), 'livery isn’t ticked');
  ok(await page.getByRole('button', { name: /Send/ }).last().isDisabled(), 'nothing to send yet');
  await tap('Something else');
  await fill('What’s it for?', 'Broken fence rail');
  await fill('Price', '40');
  await tap(/^Add it/);
  await tap(/Send · £40/);
  await see('Sent to Sophie');
  const invoices = added(await db());
  same(invoices.length, before + 1, 'one more invoice');
  const invoice = invoices.find((i) => total(i) === 40);
  same(
    invoice?.lines.map((l) => l.description),
    ['Broken fence rail'],
    'only that',
  );
  await go('/invoice/new?ownerId=u_sophie');
  await chooseMonth(api, month(1));
  await see(/Send · £180/);
});

test('invoicing everyone twice bills once', async ({ api, go, tap, db, see, gone }) => {
  await go('/invoice/run');
  await chooseMonth(api);
  await tap(/Send 3/);
  await see(new RegExp(`Send 3 invoices for ${TO_BILL}, £1,\\d{3}.00 in all`));
  await tap('Send', { exact: true });
  await see('3 invoices sent');
  same(added(await db()).length, 3, 'sent');
  await go('/invoice/run');
  await chooseMonth(api);
  await gone(/Send 3/);
  same(added(await db()).length, 3, 'and no more');
});

test('everyone as drafts, then deleting one frees its extras', async ({ api, go, tap, db, see }) => {
  await go('/invoice/run');
  await chooseMonth(api);
  await tap('Save drafts');
  let yard = await db();
  const drafts = added(yard);
  same(
    drafts.map((i) => i.status),
    ['Draft', 'Draft', 'Draft'],
    'drafts',
  );
  ok(!yard.notifications.some((n) => drafts.some((i) => n.href?.includes(i.id))), 'nobody told about drafts');
  const olivias = drafts.find((i) => i.ownerId === 'u_olivia');
  await go('/invoice/' + olivias.id);
  await tap('More for this invoice');
  await tap(/Delete this draft/);
  await tap('Delete', { exact: true });
  await see(/deleted/i);
  yard = await db();
  ok(!yard.invoices.some((i) => i.id === olivias.id), 'draft gone');
  same([lessonsBilled(yard, 'u_olivia'), extrasBilled(yard, 'u_olivia')], [0, 0], 'lessons and extras free');
});

test('part of a month, and not charged, in the run', async ({ api, go, tap, fill, db, see, text }) => {
  await go('/invoice/run');
  await chooseMonth(api);
  await tap(/Sophie Lane/);
  await tap(/Here for part of the month/);
  await fill('Days to charge', '10');
  await tap(/Charge 10 days/);
  const days = Number((await text()).match(/10 of (\d+) days/)?.[1]);
  ok(days >= 28 && days <= 31, `says ten of the month’s days, not ${days}`);
  await tap(/Send 3/);
  await tap('Send', { exact: true });
  await see('3 invoices sent');
  const invoice = added(await db()).find((i) => i.ownerId === 'u_sophie');
  const livery = invoice.lines.find((l) => /DIY/.test(l.description));
  ok(Math.abs(livery.qty * livery.unitPrice - (180 / days) * 10) < 0.06, `ten days’ share: ${JSON.stringify(livery)}`);
});

test('automatic invoices: settings stick', async ({ go, tap, db, page }) => {
  await go('/invoice/auto');
  await page.getByRole('switch', { name: /^Invoice everyone each month/ }).click();
  await tap('28 days', { role: 'radio' });
  await tap(/Send them for me/, { role: 'radio' });
  const { on, dueDays, send } = (await db()).yard.autoInvoice;
  same([on, dueDays, send], [true, 28, true], 'saved');
});

/* ---------- Getting paid ---------- */

test('record a payment, undo it, record part, then take it off', async ({ go, tap, fill, db, see }) => {
  await go('/invoice/i3');
  await tap('Record a payment');
  await tap(/Record £320/);
  await see('Paid', { exact: true });
  let yard = await db();
  same(paid(yard, 'i3'), 520, 'all of it');
  ok(told(yard, 'u_james', /thank/i), 'James thanked');
  await tap('Undo');
  yard = await db();
  same(paid(yard, 'i3'), 200, 'undone');
  ok(!told(yard, 'u_james', /thank/i), 'and the thank-you with it');
  await tap('Record a payment');
  await fill('How much?', '100');
  await tap(/Record £100/);
  await see('Left to pay of £520.00');
  same(paid(await db(), 'i3'), 300, 'paid so far');
  await tap(/More for the £100.00 payment/);
  await tap(/Take this payment off/);
  await tap('Take it off');
  same(paid(await db(), 'i3'), 200, 'back to 200');
});

test('owner pays by transfer, yard confirms, owner is thanked', { tag: '@olivia' }, async ({ go, tap, db, see, as, page }) => {
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await go('/invoice/i2');
  await tap(/Pay £872/);
  await tap('Copy sort code');
  same(await copied(), '401234', 'sort code copied');
  await tap('Copy reference');
  same(await copied(), 'WB-1052', 'reference copied');
  await tap('I’ve sent the transfer');
  await see('Thanks, the yard is checking');
  ok(told(await db(), 'u_yard', /Olivia.*paid/i), 'yard told');
  await as('u_yard', '/invoice/i2');
  await see(/Olivia.*paid/i);
  await tap('It’s arrived');
  const yard = await db();
  same(paid(yard, 'i2'), 872, 'recorded once');
  ok(told(yard, 'u_olivia', /thank/i), 'Olivia thanked');
});

test('print page has the invoice and nothing else', async ({ go, tap, context, page }) => {
  await go('/invoice/i3');
  await tap('More for this invoice');
  const [print] = await Promise.all([context.waitForEvent('page'), tap(/Print or save/)]);
  await print.getByText('WB-1053').first().waitFor();
  const said = await print.evaluate(() => document.body.innerText);
  for (const words of ['James Carter', '520.00', '320.00', '40-12-34']) ok(said.includes(words), `no ${words}: ${said}`);
  ok(!/Billing|Messages/.test(said), 'only the invoice');
  const fonts = await print.evaluate(async () =>
    [...(await document.fonts.ready)].filter((f) => f.status === 'loaded').map((f) => f.family),
  );
  ok(
    fonts.some((f) => /Montserrat/.test(f)) && fonts.some((f) => /HoofHomeSerif/.test(f)),
    `in the app’s own lettering: ${fonts}`,
  );
  await Promise.all([print.waitForEvent('close'), print.getByRole('button', { name: 'Close', exact: true }).click()]);
});

test('an owner can’t open somebody else’s invoice', { tag: '@olivia' }, async ({ go, see }) => {
  await go('/invoice/i3');
  await see('This invoice isn’t here');
});

/* ---------- Who pays what ---------- */

const livery = (invoice) => invoice.lines.filter((l) => l.from?.livery).map((l) => [l.description.split(' (')[0], l.unitPrice]);

test('an owner’s own livery price is used by “Invoice everyone”, month after month', async ({ api, go, tap, fill, see, db }) => {
  await go('/client/u_james');
  await tap(/^Monty.*£520/, { role: 'link' });
  await tap('A different price for James', { role: 'switch' });
  await fill('Price a month', '475.50');
  await tap('Save');
  await see('Monty: Full livery, £475.50 a month');
  await see('Their own price, usually £520.00');
  const { livery: kind, price } = (await db()).users.find((u) => u.id === 'u_james').ownPrices.h_monty;
  same([kind, price], ['Full', 475.5], 'kept');
  await go('/invoice/run');
  await chooseMonth(api, month(1));
  await tap(/Send 3/);
  await tap('Send', { exact: true });
  await see('3 invoices sent');
  const invoices = added(await db());
  same(livery(invoices.find((i) => i.ownerId === 'u_james')), [['Full livery — Monty', 475.5]], 'James pays his own price');
  ok(
    livery(invoices.find((i) => i.ownerId === 'u_olivia')).some(([, price]) => price === 520),
    'Olivia still pays the usual one',
  );
});

test('automatic invoices use an owner’s own price, only for the livery it was agreed for', async ({ prep, go, db, date }) => {
  await prep((yard) => {
    yard.users.find((u) => u.id === 'u_james').ownPrices = { h_monty: { livery: 'Full', price: 475 } };
    // Agreed while she was on full livery, and she's on DIY now.
    yard.users.find((u) => u.id === 'u_sophie').ownPrices = { h_duchess: { livery: 'Full', price: 400 } };
    yard.yard.autoInvoice = { on: true, day: 1, dueDays: 14, send: true, extras: false };
  });
  const d = new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 2, 12);
  await date(next.toISOString().slice(0, 10));
  await go('/yard');
  const invoices = added(await db());
  const pays = (who) => livery(invoices.find((i) => i.ownerId === who));
  same(pays('u_james'), [['Full livery — Monty', 475]], 'his own price');
  same(pays('u_sophie'), [['DIY livery — Duchess', 180]], 'the usual price');
});

test('put an owner on another livery price, and back from their own', async ({ prep, go, tap, see, gone, db }) => {
  await prep((yard) => {
    yard.users.find((u) => u.id === 'u_james').ownPrices = { h_monty: { livery: 'Full', price: 475 } };
  });
  await go('/pricing');
  await see('Who pays what');
  await see('1 at a different price');
  await tap(/^James Carter/, { role: 'link' });
  await tap(/^Part · £340/, { role: 'radio' });
  await tap('A different price for James', { role: 'switch' });
  await tap('Save');
  await see('Monty: Part livery, £340.00 a month');
  await gone('Their own price');
  const yard = await db();
  same(yard.horses.find((h) => h.id === 'h_monty').livery, 'Part', 'livery type');
  ok(!yard.users.find((u) => u.id === 'u_james').ownPrices, 'no price of his own');
});

test('owners aren’t sent the price agreed with them', { tag: '@server' }, async ({ prep, go, db, as, page }) => {
  await prep((yard) => {
    yard.users.find((u) => u.id === 'u_james').ownPrices = { h_monty: { livery: 'Full', price: 475.25 } };
  });
  await go('/yard');
  const bodies = [];
  page.on('response', async (r) => bodies.push(await r.text().catch(() => '')));
  await as('u_james', '/owner');
  await go('/profile');
  await db();
  ok(bodies.some((b) => b.includes('Monty')) && !bodies.some((b) => b.includes('475.25')), 'it isn’t sent to him');
});
