// Each person's own settings, notifications and data, messages to several people, the menus, and the yard's figures.
const { test, ok, same, call, sql, wait } = require('../support/helpers');

const person = (yard, id) => yard.users.find((u) => u.id === id);
const lastMessage = (yard, who) => yard.threads.find((t) => t.ownerId === who).messages.at(-1).body;

/* ---------- Your own settings ---------- */

test(
  'your details save by themselves; a wrong email is questioned',
  { tag: '@olivia' },
  async ({ go, fill, see, gone, db, page, home }) => {
    const type = async (label, words) => {
      await fill(label, words);
      await page.keyboard.press('Tab');
    };
    await go('/profile');
    await type('Name', 'Olivia Marsh');
    await see('Saved', { exact: true });
    await type('Mobile', '07700 111222');
    await type('Email', 'olivia at home');
    await see('Needs to look like name@example.com.');
    const { name, phone, email } = person(await db(), 'u_olivia');
    same([name, phone, /@/.test(email)], ['Olivia Marsh', '07700 111222', true], 'details');
    await type('Email', 'olivia@marsh.test');
    await gone('Needs to look like');
    same(person(await db(), 'u_olivia').email, 'olivia@marsh.test', 'email');
    if (home) await see(/^The one the yard sees\. You log in with/);
  },
);

test('next of kin: the yard sees who to ring', { tag: '@olivia' }, async ({ go, fill, see, db, as, page }) => {
  await go('/profile');
  await fill('Their name', 'Tom Bennett');
  await fill('Their phone', '07700 333444');
  await fill('They’re your…', 'Husband');
  await page.keyboard.press('Tab');
  const kin = { name: 'Tom Bennett', phone: '07700 333444', relation: 'Husband' };
  same(person(await db(), 'u_olivia').emergency, kin, 'kin');
  await as('u_staff', '/client/u_olivia');
  await see('Next of kin · husband · 07700 333444');
});

test('quiet hours: on, times, off, for each person', async ({ go, tap, see, db, page, as }) => {
  const press = () => page.getByRole('switch', { name: /^Silence push/ }).click();
  await go('/profile');
  await press();
  await see(/^Silenced from 21:00 to 07:00 the next morning/);
  await tap(/^From:/);
  await tap('22:30', { role: 'radio', exact: true });
  const { from, to } = person(await db(), 'u_yard').quiet;
  same([from, to], ['22:30', '07:00'], 'hours');
  await press();
  ok(!person(await db(), 'u_yard').quiet, 'off');
  await as('u_staff', '/profile');
  await press();
  const yard = await db();
  ok(person(yard, 'u_staff').quiet && !person(yard, 'u_yard').quiet, 'only Tom’s');
});

test(
  'change your password: wrong one, too short, right',
  { tag: ['@olivia', '@errors-expected'] },
  async ({ go, tap, fill, see, home }) => {
    const change = async (current, next) => {
      await fill('Current password', current);
      await fill('New password', next);
      await tap('Change password', { exact: true });
    };
    await go('/profile');
    await tap(/^Change your password/, { role: 'link' });
    await change('nope nope', 'a new password');
    await see('Your current password isn’t right.');
    await change('hoofandhome', 'short');
    await see(/at least 8/i);
    await change('hoofandhome', 'a new password');
    await see('Your password has been changed');
    if (home) {
      const [{ password }] = await sql(`select password from auth.users where id = '${home.map.u_olivia}'`);
      same(password, 'a new password', 'the new one works');
    }
  },
);

test('download your data: yours only', { tag: '@olivia' }, async ({ go, download }) => {
  await go('/profile');
  const { text } = await download(/^Download your data/, { role: 'link' });
  ok(/Bramble/.test(text) && /WB-1052/.test(text), 'hers');
  ok(!/Monty|WB-1053/.test(text), 'nobody else’s');
  ok(!/undefined|\[object|NaN/.test(text), 'nothing odd in it');
});

test(
  'delete your account: type DELETE, the yard is told, invoices stay',
  { tag: '@olivia' },
  async ({ go, tap, fill, see, page, arrive, home }) => {
    await go('/profile');
    await tap('Delete my account');
    ok(await page.getByRole('button', { name: 'Delete for good' }).isDisabled(), 'not until it’s typed');
    await fill('To confirm, type DELETE', 'delete');
    await tap('Delete for good');
    await see('The whole yard, in one place');
    await arrive('/');
    const yard = home
      ? await call(`db?yard=${home.yard}`)
      : JSON.parse(await page.evaluate(() => localStorage.getItem('hoofandhome:yard:y_willowbrook')));
    ok(!person(yard, 'u_olivia') && !yard.horses.some((h) => h.ownerId === 'u_olivia'), 'she and her horses are gone');
    ok(
      yard.invoices.some((i) => i.ownerId === 'u_olivia'),
      'invoices stay',
    );
    ok(
      yard.notifications.some((n) => n.userId === 'u_yard' && /Olivia/.test(n.title + n.body)),
      'yard told',
    );
  },
);

test('someone who runs a yard is sent to remove it first', async ({ go, tap, fill, see, path }) => {
  await go('/profile');
  await tap('Delete my account');
  await see(/^You run Willowbrook Farm/);
  await fill('To confirm, type DELETE', 'DELETE');
  await tap('Delete for good');
  await wait(500);
  same(path(), '/profile', 'stays');
});

test('swap between the sample’s people', { tag: '@sample' }, async ({ go, tap, see, arrive }) => {
  await go('/profile');
  await tap(/^Switch account/, { role: 'link' });
  await tap(/^James Carter/, { role: 'link' });
  await arrive('/owner');
  await see(/^Good .*, James/);
});

test('arrange sections: only your view, and the usual order back', async ({ go, tap, answer, db, as, page }) => {
  const headings = () => page.evaluate(() => [...document.querySelectorAll('h2,[role=heading]')].map((h) => h.textContent));
  await go('/yard');
  const usual = await headings();
  await tap('Arrange sections');
  const up = page.getByRole('dialog').getByRole('button', { name: /up$/ });
  await up.first().waitFor();
  const sections = await up.count();
  ok(sections > 3, `${sections} sections`);
  // The last one, all the way to the top.
  const last = await up.last().getAttribute('aria-label');
  for (let i = 1; i < sections; i++) await answer(last);
  await tap('Done', { exact: true });
  await wait(400);
  const now = await headings();
  ok(JSON.stringify(now) !== JSON.stringify(usual), 'moved');
  same(Object.values(person(await db(), 'u_yard').layout)[0].length >= sections, true, 'saved');
  await go('/yard');
  same(await headings(), now, 'still so after opening it again');
  await tap('Arrange sections');
  await tap('Usual order');
  await tap('Done', { exact: true });
  await wait(400);
  same(await headings(), usual, 'usual order');
  await as('u_staff', '/yard');
  ok(!person(await db(), 'u_staff').layout, 'nobody else’s changed');
});

/* ---------- Notifications ---------- */

test('notifications: open one, then all read', { tag: '@olivia' }, async ({ go, tap, see, gone, db, page, prep, arrive }) => {
  const read = async () => (await db()).notifications.filter((n) => n.userId === 'u_olivia').map((n) => [n.title, n.read]);
  await prep((yard) => {
    const news = [1, 2, 3].map((n) => ({
      id: `n_t${n}`,
      userId: 'u_olivia',
      kind: 'message',
      key: `test:${n}`,
      delivered: true,
      title: `News ${n}`,
      body: `Something ${n}`,
      at: new Date(Date.now() - n * 60000).toISOString(),
      read: false,
      href: '/noticeboard',
    }));
    yard.notifications = yard.notifications.filter((n) => n.userId !== 'u_olivia').concat(news);
  });
  await go('/notifications');
  await see('New', { exact: true });
  await tap(/^News 2/, { role: 'link' });
  await arrive('/noticeboard');
  same(
    (await read()).filter(([title]) => /^News/.test(title)).sort(),
    [
      ['News 1', false],
      ['News 2', true],
      ['News 3', false],
    ],
    'just that one',
  );
  await page.goBack();
  await tap('Mark all as read');
  await see('All read');
  await gone('Mark all as read');
  ok(
    (await read()).every(([, r]) => r),
    'all read',
  );
});

/* ---------- Messages ---------- */

test('message one barn', async ({ go, tap, see, fill, db, page, arrive }) => {
  await go('/broadcast');
  const notices = (await db()).updates.length;
  await tap('Top Barn', { role: 'radio', exact: true });
  await fill('Message', 'Hay is late today');
  const people = Number((await page.getByRole('button', { name: /^Send to \d/ }).innerText()).match(/\d+/)[0]);
  await tap(/^Send to/);
  await see(/^Sent to/);
  await arrive('/yard/messages');
  const yard = await db();
  const got = yard.threads.filter((t) => t.messages.at(-1)?.body === 'Hay is late today').map((t) => t.ownerId);
  same(got.length, people, 'as many as it said');
  const barn = (h) => yard.stables.find((s) => s.id === h.stableId)?.block ?? h.barn;
  ok(
    got.every((id) => yard.horses.some((h) => h.ownerId === id && barn(h) === 'Top Barn')),
    `only Top Barn: ${got}`,
  );
  same(yard.updates.length, notices, 'not on the noticeboard');
});

test('message a chosen few, pinned too; each has it in their own chat', async ({ go, tap, see, fill, db, page, as }) => {
  const WORDS = 'Gate code is changing';
  await go('/broadcast');
  await tap('Choose people', { role: 'radio' });
  ok(await page.getByRole('button', { name: 'Choose who to send it to' }).isDisabled(), 'nobody yet');
  await page.getByRole('checkbox', { name: /^Olivia Bennett/ }).click();
  await page.getByRole('checkbox', { name: /^James Carter/ }).click();
  await fill('Message', WORDS);
  await page.getByRole('switch', { name: /^Pin it/ }).click();
  await tap('Send to 2 people');
  await see('Sent to 2 people');
  const yard = await db();
  const got = yard.threads.filter((t) => t.messages.at(-1)?.body === WORDS).map((t) => t.ownerId);
  same(got.sort(), ['u_james', 'u_olivia'], 'both');
  ok(
    yard.updates.some((u) => u.body === WORDS && u.pinned),
    'pinned',
  );
  await as('u_olivia', '/thread/u_olivia');
  await see(WORDS);
  await see('From the yard, to several people');
  await go('/noticeboard');
  await see(WORDS);
});

test('on a computer Enter sends, Shift and Enter doesn’t', { tag: '@computer' }, async ({ go, db, page, value }) => {
  await go('/thread/u_olivia');
  await page.getByLabel('Write a message').click();
  await page.keyboard.type('One');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('Two');
  same(await value('Write a message'), 'One\nTwo', 'new line');
  await page.keyboard.press('Enter');
  same(lastMessage(await db(), 'u_olivia'), 'One\nTwo', 'message');
  same(await value('Write a message'), '', 'sent');
});

test('on a phone the return key starts a new line', async ({ go, tap, db, page, value }) => {
  await go('/thread/u_olivia');
  await page.getByLabel('Write a message').click();
  await page.keyboard.type('One');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Two');
  same(await value('Write a message'), 'One\nTwo', 'new line');
  await tap('Send', { exact: true });
  same(lastMessage(await db(), 'u_olivia'), 'One\nTwo', 'message');
});

/* ---------- Menus ---------- */

test('switching parts off hides them for everyone, and back on', async ({ go, see, gone, db, as, page, path }) => {
  const pressAll = async () => {
    for (const s of await page.getByRole('switch').all()) await s.click();
  };
  const switches = async () => Object.values((await db()).yard.features ?? {});
  await go('/features');
  await pressAll();
  ok(
    (await switches()).every((on) => !on),
    'all off',
  );
  await go('/yard');
  await see(/^Good /);
  for (const part of ['Lessons', 'New invoice', 'Message all', 'Add event']) await gone(part);
  await go('/yard/billing');
  same(path(), '/yard', 'no billing page');
  await as('u_olivia', '/owner');
  await see(/^Good /);
  const tabs = await page.getByRole('tab').allInnerTexts();
  ok(!tabs.some((t) => /Lessons|Messages|Account/.test(t)), `tabs gone: ${tabs}`);
  await go('/lessons');
  same(path(), '/owner', 'no lessons page');
  await as('u_yard', '/features');
  await pressAll();
  await as('u_olivia', '/lessons');
  same(path(), '/lessons', 'back again');
});

for (const [who, tag, first] of [
  ['yard owner', [], '/yard'],
  ['staff', ['@staff'], '/yard'],
  ['horse owner', ['@olivia'], '/owner'],
]) {
  test(`menu: every tab opens, ${who}, phone`, { tag }, async ({ go, page, path, arrive }) => {
    await go(first);
    const tabs = page.getByRole('tablist').last().getByRole('tab');
    const n = await tabs.count();
    ok(n >= 4, `${n} tabs`);
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      await tabs.nth(i).click();
      await wait(250);
      same(await tabs.nth(i).getAttribute('aria-selected'), 'true', `${await tabs.nth(i).innerText()} is lit`);
      seen.add(path());
    }
    same(seen.size, n, 'each its own page');
    await go('/profile');
    await tabs.first().click();
    await arrive(first);
  });

  test(`menu: every tab opens, ${who}, computer`, { tag: [...tag, '@computer'] }, async ({ go, page, path }) => {
    await go(first);
    const lit = page.locator('[role=link][aria-current=page]').first();
    const links = lit.locator('xpath=..').locator(':scope > [role=link]');
    const n = await links.count();
    ok(n >= 4, `${n} links`);
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      await links.nth(i).click();
      await wait(250);
      same(await links.nth(i).getAttribute('aria-current'), 'page', `${await links.nth(i).innerText()} is lit`);
      seen.add(path());
    }
    same(seen.size, n, 'each its own page');
  });
}

/* ---------- The yard's figures ---------- */

test('billing: filters, search, sending drafts', async ({ go, tap, answer, see, db, page, prep }) => {
  await prep((yard) => {
    yard.invoices.push({
      ...yard.invoices.find((i) => i.id === 'i2'),
      id: 'i_dr',
      number: 'WB-1999',
      status: 'Draft',
      ownerId: 'u_sophie',
      lines: [{ id: 'l1', description: 'Test line', qty: 1, unitPrice: 12 }],
      livery: undefined,
    });
  });
  await go('/yard/billing');
  await see('1 draft invoice to send');
  await tap(/^Drafts/, { role: 'radio' });
  await see(/WB-1999/);
  // Nobody has to search through one or two: the box comes with a longer list.
  const search = page.getByPlaceholder('Search by owner, horse or number');
  same(await search.count(), 0, 'search boxes over one draft');
  await tap(/^All/, { role: 'radio' });
  await search.fill('zzz');
  await see(/No invoices match “zzz”/);
  await search.fill('');
  await page.getByText('Send it', { exact: true }).click();
  await answer('Send');
  await see('1 invoice sent');
  const yard = await db();
  same(yard.invoices.find((i) => i.id === 'i_dr').status, 'Sent', 'sent');
  ok(
    yard.notifications.some((n) => n.userId === 'u_sophie' && /i_dr/.test(n.href)),
    'Sophie told',
  );
  await tap(/^Paid/, { role: 'radio' });
  await see(/WB-1054/);
});

test('accounts: each kind of file, and your own dates', async ({ go, tap, see, download, db }) => {
  await go('/accounts');
  const { invoices, payments } = await db();
  const rows = (file) => file.text.trim().split('\n');
  await tap('Everything', { role: 'radio', exact: true });
  for (const [kind, heading] of [
    ['Xero', /ContactName/],
    ['QuickBooks', /InvoiceNo/],
    ['Spreadsheet', /Outstanding|Still/],
  ]) {
    await tap(kind, { role: 'tab', exact: true });
    const file = await download(/^Invoices/);
    ok(heading.test(rows(file)[0]), `${kind} starts ${rows(file)[0]}`);
    ok(/WB-1052/.test(file.text) && !/undefined|NaN/.test(file.text), kind);
    if (kind === 'Spreadsheet')
      same(rows(file).length, 1 + invoices.filter((i) => i.status !== 'Draft').length, 'one row for each');
  }
  same(rows(await download(/^Payments/)).length, 1 + payments.length, 'payments');
  await tap('Choose dates', { role: 'radio', exact: true });
  await tap('This tax year', { role: 'radio', exact: true });
  await tap('Change', { exact: true });
  await tap(/^Month/);
  await tap('January', { role: 'radio', exact: true });
  for (let i = 0; i < 5; i++) await tap('One less: Day');
  await tap('Save', { exact: true });
  await see('Tax year starts on 1 January');
  same((await db()).yard.accounts.taxYearStart, '01-01', 'kept');
});

test('reports: pick a barn', async ({ go, tap, text }) => {
  await go('/reports');
  const all = await text();
  await tap(/^Top Barn/, { role: 'radio' });
  const barn = await text();
  ok(barn !== all, 'different figures');
  ok(!/NaN|undefined/.test(barn), 'nothing odd in them');
});
