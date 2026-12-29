// The yard's settings, one section at a time.
const { test, ok, same, wait } = require('../support/helpers');

const open = ({ go }, section) => go(`/yard-settings?tab=${encodeURIComponent(section)}`);

/* ---------- About ---------- */

test('about: saves when you leave the box, and the name can’t be left empty', async ({ go, fill, value, see, db, page }) => {
  const type = async (label, words) => {
    await fill(label, words);
    await page.keyboard.press('Tab');
  };
  await go('/yard-settings');
  await type('Yard name', '  Willow Farm ');
  await see('Saved', { exact: true });
  await type('Address', 'New Lane');
  await type('About the yard', 'Friendly yard');
  const { name, address, about } = (await db()).yard;
  same([name, address, about], ['Willow Farm', 'New Lane', 'Friendly yard'], 'saved');
  await type('Yard name', '');
  same(await value('Yard name'), 'Willow Farm', 'back to what it was');
  same((await db()).yard.name, 'Willow Farm', 'not emptied');
  await go('/yard');
  await see(/Willow Farm · /);
});

test('typing then going straight back still saves', async ({ go, tap, fill, db, page }) => {
  await go('/profile');
  await tap(/^Yard settings/, { role: 'link' });
  await fill('Address', 'Typed and left');
  await page.goBack();
  same((await db()).yard.address, 'Typed and left', 'address');
});

test(
  'a setting changed on another device isn’t put back by this one',
  { tag: '@server' },
  async ({ go, tap, value, other, db, page }) => {
    const NEW = 'From the other one';
    await go('/profile');
    await tap(/^Yard settings/, { role: 'link' });
    const theirs = await other('u_yard', '/yard-settings');
    await theirs.fill('Address', NEW);
    await theirs.page.keyboard.press('Tab');
    await page.waitForFunction((words) => [...document.querySelectorAll('input, textarea')].some((b) => b.value === words), NEW);
    same(await value('Address'), NEW, 'shows here');
    await page.getByLabel('Address', { exact: true }).click();
    await page.keyboard.press('Tab');
    await page.goBack();
    same((await db()).yard.address, NEW, 'still theirs');
  },
);

test('arenas: add, rename (bookings follow), remove, hours', async ({ prep, go, tap, fill, db, page }) => {
  let was;
  await prep((yard) => {
    was = yard.yard.arenas;
    yard.bookings = [{ id: 'bk_t', arena: was[0], date: '2030-01-02', hour: 9, userId: 'u_yard' }];
  });
  await go('/yard-settings');
  await fill('Add to arenas', 'Field arena');
  await page.keyboard.press('Enter');
  same((await db()).yard.arenas, [...was, 'Field arena'], 'added');
  await tap(`Rename ${was[0]}`);
  await fill('Name', 'Big school');
  await tap('Save', { exact: true });
  const { yard, bookings } = await db();
  same([yard.arenas[0], bookings[0].arena], ['Big school', 'Big school'], 'renamed');
  await tap('Remove Field arena');
  same((await db()).yard.arenas.includes('Field arena'), false, 'still there');
  await tap(/^Arenas open/);
  await tap('08:00', { role: 'radio', exact: true });
  same((await db()).yard.arenaOpenHour, 8, 'opens at');
});

/* ---------- Barns and fields ---------- */

test('barns: add, more and fewer stables, a horse in the way, rename, remove', async ({
  api,
  tap,
  answer,
  fill,
  see,
  go,
  db,
}) => {
  const stables = (yard, barn) => yard.stables.filter((s) => s.block === barn).map((s) => s.name);
  await open(api, 'Barns');
  await tap('Add barn');
  await fill('Barn name', 'The Dairy');
  await tap('One less: stables', { exact: true });
  await answer('Add barn');
  await see('The Dairy added, with 9 stables');
  const dairy = stables(await db(), 'The Dairy');
  same([dairy.length, dairy[0], dairy[8]], [9, 'Dairy 1', 'Dairy 9'], 'numbered');
  await tap('One more: stables in The Dairy');
  await tap('One more: stables in The Dairy');
  same(stables(await db(), 'The Dairy').length, 11, 'two more');

  // Monty is in Middle 1 and Duchess in Middle 2, so neither can go.
  await tap('One less: stables in Middle Barn');
  await see(/^Middle 2 has a horse in\. Move them first/);
  same(stables(await db(), 'Middle Barn'), ['Middle 1', 'Middle 2'], 'both still there');

  await tap('More for Middle Barn');
  await tap('Rename');
  await fill('Barn name', 'Long Barn');
  await tap('Save', { exact: true });
  let yard = await db();
  same(stables(yard, 'Long Barn'), ['Long 1', 'Long 2'], 'its stables are renamed too');
  const inside = yard.stables.filter((s) => s.block === 'Long Barn').map((s) => s.id);
  const horses = yard.horses.filter((h) => inside.includes(h.stableId)).map((h) => h.id);
  same(horses.length, 2, 'its horses are still in');

  await tap('More for Long Barn');
  await tap('Remove barn');
  await see(/its horses will need a new home/);
  await answer('Remove barn');
  yard = await db();
  ok(!yard.yard.barns.includes('Long Barn') && !stables(yard, 'Long Barn').length, 'gone');
  ok(
    yard.horses.filter((h) => horses.includes(h.id)).every((h) => !h.stableId && !h.barn),
    'its horses have no stable',
  );
  await go('/yard/yard');
  await see('No barn yet');
});

test('fields: add, notes, rest, remove', async ({ api, tap, answer, fill, see, db, page }) => {
  const field = async () => (await db()).paddocks.find((p) => p.name === 'Bottom paddock');
  await open(api, 'Turnout');
  await fill('New field', 'Bottom paddock');
  await tap('Add field');
  await see('Bottom paddock added');
  await page.getByLabel('Notes', { exact: true }).last().fill('Electric fence');
  await page.keyboard.press('Tab');
  await page
    .getByRole('switch', { name: /^Resting/ })
    .last()
    .click();
  const { notes, resting } = await field();
  same([notes, resting], ['Electric fence', true], 'notes and resting');
  await tap('More for Bottom paddock');
  await tap('Remove field');
  await answer('Remove field');
  ok(!(await field()), 'gone');
});

/* ---------- Money ---------- */

test('bank details: dashes by themselves, then on the owner’s invoice', async ({ api, tap, fill, value, see, db, as, page }) => {
  await open(api, 'Payments');
  ok(await page.getByRole('button', { name: 'Saved' }).isDisabled(), 'nothing to save yet');
  await fill('Account name', 'Willow Ltd');
  await fill('Sort code', '112233');
  await fill('Account number', '87654321');
  same(await value('Sort code'), '11-22-33', 'dashes');
  await tap('Save payment details');
  await see('Payment details saved');
  const { sortCode, accountName, accountNumber } = (await db()).yard.payment;
  same([sortCode, accountName, accountNumber], ['11-22-33', 'Willow Ltd', '87654321'], 'saved');
  await as('u_olivia', '/invoice/i2');
  await see('11-22-33');
  await see('Willow Ltd');
});

test('livery prices save after a pause, and never as £0 by accident', async ({ api, fill, value, db, page }) => {
  const price = async () => (await db()).yard.liveryPrices.Full;
  await open(api, 'Livery Types');
  await fill('Price of Full livery', '545.50');
  await wait(900);
  same(await price(), 545.5, 'saved');
  await fill('Price of Full livery', '');
  await wait(900);
  same(await price(), 545.5, 'emptied');
  await page.keyboard.press('Tab');
  same(await value('Price of Full livery'), '545.50', 'comes back');
});

test('extras: which owners can ask for, a new price, a new kind, remove and undo', async ({
  go,
  tap,
  answer,
  fill,
  see,
  gone,
  db,
  as,
  page,
}) => {
  const extra = async (name) => (await db()).services.find((s) => s.name === name);
  await go('/pricing');
  await tap('More for Bag of shavings');
  await tap(/^Make it invoice only/);
  await fill('Price of Bag of shavings', '9.5');
  await page.keyboard.press('Tab');
  const { requestable, price } = await extra('Bag of shavings');
  same([requestable, price], [false, 9.5], 'invoice only, and dearer');
  await tap('Add something else');
  await fill('What is it?', 'Solarium');
  await fill('Price', '4');
  await fill('Per', 'per session');
  await fill('New category', 'Treats');
  await tap('Add it');
  await see('Solarium added to your prices');
  const s = await extra('Solarium');
  same([s.price, s.unit, s.category, s.requestable], [4, 'per session', 'Treats', true], 'added');
  await tap('More for Solarium');
  await tap('Remove', { exact: true });
  await answer('Remove');
  await see('Solarium removed');
  ok(!(await extra('Solarium')), 'gone');
  await tap('Undo');
  ok(await extra('Solarium'), 'back');
  await as('u_olivia', '/service-request');
  await see('Solarium');
  await gone('Bag of shavings');
});

test('lessons: who gives them, and prices that follow the 30 minutes', async ({ api, fill, value, db, page }) => {
  await open(api, 'Lessons');
  await fill('Instructor', 'Jo Marsh');
  await page.keyboard.press('Tab');
  await fill('Price of 30 minutes', '40');
  await wait(900);
  const { instructor, lessonPrice } = (await db()).yard;
  same([instructor, lessonPrice], ['Jo Marsh', 40], 'saved');
  same(await value('Price of 60 minutes'), '80', 'an hour is twice that');
});

test('subscription: another yard’s code, but not your own or a made-up one', async ({ api, tap, fill, see, codes, oakfield }) => {
  const use = async (code) => {
    await fill('Code', code);
    await tap('Use this code');
  };
  const theirs = await oakfield();
  await open(api, 'Subscription');
  await see('You’ve nothing to pay');
  await tap(/^Enter a code/, { role: 'link' });
  await use('NOPE-1');
  await see(/^That code isn.t recognised\./);
  await use(codes.referral);
  await see(/^That.s your own referral code/);
  await use(theirs.referral);
  await see(/^Thanks! Oakfield Livery referred you, and they.ve earned \d+ months free\./);
});

/* ---------- People ---------- */

test('people: by hand, make them staff, take them out', async ({ api, go, tap, answer, fill, see, db }) => {
  const amy = async () => (await db()).users.find((u) => u.name === 'Amy Green');
  await open(api, 'Users');
  await tap('Add by hand');
  await fill('Name', 'Olivia Bennett');
  await see('Olivia Bennett is already on the list.');
  await fill('Name', 'Amy Green');
  await fill('Phone', '07700 900999');
  await tap('Add them');
  await see('Amy Green added');
  const { role, phone, setupFee } = await amy();
  same([role, phone, !!setupFee], ['owner', '07700 900999', true], 'added');
  await tap('More for Amy Green');
  await tap(/^Make them staff/);
  await answer('Make staff');
  same((await amy()).role, 'staff', 'role');
  await tap('More for Amy Green');
  await tap('Remove from the yard');
  await answer('Remove');
  ok(!(await amy()), 'gone');

  await tap('More for James Carter');
  await tap('Remove from the yard');
  await see(/Monty will come off the yard’s list/);
  await see(/They still owe £320\.00/);
  await answer('Remove');
  const yard = await db();
  ok(!yard.users.some((u) => u.id === 'u_james') && !yard.horses.some((h) => h.id === 'h_monty'), 'James and Monty gone');
  ok(
    yard.invoices.some((i) => i.ownerId === 'u_james'),
    'his invoices stay',
  );
  await go('/yard/billing');
  await see('Left the yard');
});

test('new owner checklist: add, rename, tick on their page', async ({ api, go, tap, fill, see, db, page }) => {
  await open(api, 'Users');
  await page.getByPlaceholder('e.g. Gate code given').fill('Boot room key');
  await tap('Add', { exact: true });
  const { id } = (await db()).yard.checklist.find((x) => x.label === 'Boot room key');
  await tap('Rename Boot room key');
  await fill('Name', 'Tack room key');
  await tap('Save', { exact: true });
  same((await db()).yard.checklist.find((x) => x.id === id)?.label, 'Tack room key', 'renamed, not replaced');
  await go('/client/u_olivia');
  await page.getByRole('checkbox', { name: 'Tack room key' }).click();
  await see(/Ticked by Harriet on/);
  same((await db()).users.find((u) => u.id === 'u_olivia').checks[id].by, 'u_yard', 'who ticked it');
});

test('owners aren’t told “Not yet” about something that’s been ticked', async ({ go, see, db, text, as, page, home }) => {
  // A fault that's still to be put right: the server doesn't send owners the yard's ticks (PRIVATE_FIELDS, src/data/sync.ts),
  // but their page lists what's to be ticked. Once it's mended, this will complain that it passed: take this line out then.
  test.fail(!!home, 'Owners see “Not yet” whatever the yard has ticked');
  await go('/client/u_olivia');
  await page.getByRole('checkbox', { name: 'Passport seen' }).click();
  await db();
  await as('u_olivia', '/owner/account');
  await see('Your paperwork');
  ok(!/Passport seen\s+Not yet/.test(await text()), 'says it isn’t done');
});

test('yard code: too short, taken, a new one, one made up', async ({ api, tap, fill, value, see, db, oakfield }) => {
  const change = async (code) => {
    await fill('New yard code', code);
    await tap('Save the new code');
  };
  const theirs = await oakfield();
  await open(api, 'Users');
  await tap('More for the yard code');
  await tap('Change the code');
  await change('AB');
  await see('Use at least 4 letters or numbers.');
  await change(theirs.owner);
  await see('Another yard already uses that code. Try another.');
  const code = `NEW${Math.random().toString(36).slice(2, 8)}`;
  await change(code);
  await see('Code changed. Send the new one from now on');
  same((await db()).yard.code, code.toUpperCase(), 'new code');
  await see(code.toUpperCase());
  await tap('More for the yard code');
  await tap('Change the code');
  await tap('Make one up for me');
  const madeUp = await value('New yard code');
  ok(/^WILLOWBR-\d{4}$/.test(madeUp), madeUp);
});

/* ---------- Colour and logo ---------- */

test('colour and logo: everyone sees them', async ({ api, tap, photo, see, db, as, page }) => {
  const brand = async () => (await db()).yard.brand;
  await open(api, 'Branding');
  const names = await page.getByRole('radio').evaluateAll((all) => all.map((r) => r.getAttribute('aria-label')));
  await tap(names[3], { role: 'radio' });
  const { colour } = await brand();
  ok(/^#\w{6}$/.test(colour), `colour: ${colour}`);
  await photo('Add your logo');
  await see('That’s your logo at the top of every page', { timeout: 15000 });
  ok((await brand()).logo, 'kept');
  await tap('Remove it');
  await see('Logo removed');
  ok(!(await brand()).logo, 'gone');
  await tap('Undo');
  ok((await brand()).logo, 'back');

  await as('u_olivia', '/owner');
  const rgb = `rgb(${[1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)).join(', ')})`;
  const shown = await page.evaluate(
    (c) =>
      [...document.querySelectorAll('*')].some((e) =>
        [getComputedStyle(e).color, getComputedStyle(e).backgroundColor].includes(c),
      ),
    rgb,
  );
  ok(shown, `Olivia sees ${colour}`);
  ok(await page.locator('img').count(), 'and a logo');
});

/* ---------- The yard's data ---------- */

test('download everything; removing the yard asks twice, tells owners, and can be put back', async ({
  api,
  tap,
  download,
  see,
  gone,
  db,
  as,
}) => {
  await open(api, 'Your data');
  const { name, text } = await download('Download yard data (CSV)');
  ok(/\.csv$/.test(name) && /Bramble/.test(text) && /WB-1052/.test(text) && /Olivia Bennett/.test(text), `all in ${name}`);
  ok(!/undefined|\[object|NaN/.test(text), 'nothing odd in it');

  const closing = async () => !!(await db()).yard.closing;
  await tap('Remove yard from app');
  await tap('No, keep my yard');
  same(await closing(), false, 'closing');
  await tap('Remove yard from app');
  await tap('Yes, remove Willowbrook Farm');
  await see('Removal confirmed');
  same(await closing(), true, 'closing');
  await as('u_olivia', '/owner');
  await see('Willowbrook Farm is leaving Hoof & Home');
  const hers = await download('Download my data (CSV)');
  ok(/Bramble/.test(hers.text) && !/Monty/.test(hers.text), 'only hers');
  await as('u_yard', '/yard');
  await tap('Keep or manage');
  await tap('Keep Willowbrook Farm');
  same(await closing(), false, 'closing');
  await as('u_olivia', '/owner');
  await gone('Willowbrook Farm is leaving Hoof & Home');
});

/* ---------- The menu ---------- */

test('on a computer the sections are always there', { tag: '@computer' }, async ({ go, tap, page }) => {
  await go('/yard-settings');
  for (const name of ['Barns', 'Users', 'Payments', 'Support', 'Your data']) {
    await tap(name, { role: 'tab', exact: true });
    same(await page.getByRole('tab', { name, exact: true }).getAttribute('aria-selected'), 'true', name);
  }
});

test('on a phone they’re behind one button', async ({ go, tap, see }) => {
  await go('/yard-settings');
  await tap(/^Settings menu/);
  await tap(/^Turnout/);
  await see('Move horses between fields on the Yard tab.');
  await tap('Settings menu. You’re on Turnout');
});
