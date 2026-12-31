// Removing a horse owner: 7 days' notice, what they can do meanwhile, and being taken out when it's up.
const { test, ok, same, sql, day, label } = require('../support/helpers');
const james = async (db) => (await db()).users.find((u) => u.id === 'u_james');
const notice = (n, canRequest = true) => ({ from: day(n - 7), until: day(n), byId: 'u_yard', canRequest });

test('give notice, turn extras off, keep them', async ({ go, tap, see, gone, db, page, as }) => {
  await go('/yard-settings?tab=Users');
  await tap('More for James Carter');
  await tap('Remove from the yard');
  await see('Remove James Carter?');
  await see(/They still owe £320\.00/);
  await page.getByRole('checkbox', { name: 'James can ask for extras until then' }).click();
  await tap('Give 7 days’ notice');
  await see('James has been told');
  await see(new RegExp(`Leaving ${label(7)}`));
  let j = await james(db);
  same([j.notice.until, j.notice.canRequest], [day(7), false], 'notice');
  ok(
    (await db()).horses.some((h) => h.id === 'h_monty'),
    'Monty is still there',
  );
  await tap('More for James Carter');
  await tap(/^Their notice/);
  await see(/James leaves Willowbrook Farm on/);
  await see(/7 days left/);
  await as('u_james', '/owner');
  await see('You’re being removed from Willowbrook Farm');
  await see(/turned off extras/);
  // They can still ask for care, only not for anything on the price list.
  await tap('Ask the yard');
  await see(/^Keep in/);
  await see(/has turned off extras until you leave/);
  await gone('From the price list');
  await go('/owner/account');
  await see('You’re being removed from Willowbrook Farm');
  await as('u_yard', '/client/u_james');
  await page.getByRole('checkbox', { name: 'James can ask for extras until then' }).click();
  ok((await james(db)).notice.canRequest, 'extras back on');
  await tap('Keep James at the yard');
  await gone(/James leaves/);
  ok(!(await james(db)).notice, 'no notice');
  await as('u_james', '/owner');
  await gone('You’re being removed from Willowbrook Farm');
  await tap('Ask the yard');
  await see('From the price list');
  await gone(/has turned off extras/);
  await go('/notifications');
  await see('You’re staying at Willowbrook Farm');
});

test(
  'a horse owner on notice downloads their data and changes their details',
  { tag: '@james' },
  async ({ prep, go, download, fill, db, page }) => {
    await prep((y) => void (y.users.find((u) => u.id === 'u_james').notice = notice(3)));
    await go('/owner');
    const file = await download('Download my data (CSV)');
    ok(/Monty/.test(file.text), 'Monty is in it');
    await go('/profile');
    await fill('Mobile', '07700 900777');
    await page.keyboard.press('Tab');
    const j = await james(db);
    same([j.phone, j.notice.until], ['07700 900777', day(3)], 'phone and notice');
  },
);

test('time up: gone when the yard owner opens the app', async ({ prep, go, see, db }) => {
  await prep((y) => void (y.users.find((u) => u.id === 'u_james').notice = notice(0)));
  await go('/yard');
  const y = await db();
  ok(!y.users.some((u) => u.id === 'u_james') && !y.horses.some((h) => h.id === 'h_monty'), 'James and Monty gone');
  ok(
    y.invoices.some((i) => i.ownerId === 'u_james'),
    'his invoices stay',
  );
  ok(
    y.users.some((u) => u.id === 'u_olivia'),
    'Olivia stays',
  );
  await go('/yard/billing');
  await see('Left the yard');
});

test('time up: gone when they open it themselves', { tag: ['@james', '@server'] }, async ({ prep, go, see, gone }) => {
  await prep((y) => void (y.users.find((u) => u.id === 'u_james').notice = notice(0)));
  await go('/owner');
  await see('Join the yard', { timeout: 15000 });
  await gone('Monty');
});

test('time up while it is open', { tag: ['@james', '@server', '@errors-expected'] }, async ({ go, see, home }) => {
  await go('/owner');
  await see('Your horse');
  await sql(
    `update public.records set data = data || '{"notice":{"until":"${day(0)}","canRequest":true}}' where yard_id = '${home.yard}' and kind = 'users' and id = '${home.map.u_james}'`,
  );
  await see(/^You’re no longer in Willowbrook Farm\./, { timeout: 15000 });
});

test(
  'the app carries on if the database has not been updated',
  { tag: ['@server', '@errors-expected'] },
  async ({ go, see, page }) => {
    await page.route('**/rpc/end_notices', (r) =>
      r.fulfill({
        status: 404,
        contentType: 'application/json',
        body: '{"code":"PGRST202","message":"Could not find the function"}',
      }),
    );
    await go('/yard-settings?tab=Users');
    await see('James Carter');
  },
);

test('someone added by hand goes at once', { tag: '@server' }, async ({ go, tap, fill, answer, see, db }) => {
  await go('/yard-settings?tab=Users');
  await tap('Add by hand');
  await fill('Name', 'Amy Green');
  await tap('Add them');
  await see('Amy Green added');
  await tap('More for Amy Green');
  await tap('Remove from the yard');
  await answer('Remove');
  ok(!(await db()).users.some((u) => u.name === 'Amy Green'), 'gone');
});
