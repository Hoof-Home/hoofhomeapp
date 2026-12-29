// The app on a weak signal, on none, and with two people busy at once. It's all about talking to the server, so these are
// only for the copy that does.
const { test, ok, same, call, sql, day, wait, LESSONS } = require('../support/helpers');

// Where a browser keeps what it showed last, what it hasn't managed to send yet, and who's signed in.
const COPY = 'hoofandhome:last-seen';
const UNSENT = 'hoofandhome:unsent';
const SIGN_IN = 'sb-127-auth-token';

const WELCOME = 'The whole yard, in one place';
const TODAY = /^Good (morning|afternoon|evening)/;
const UNREACHABLE = /can’t be reached from here/;

// The app tries for a few seconds before it says that there's no signal, or that it's back.
const SOON = { timeout: 15_000 };

const kept = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
/** Waits for the app to have put away a copy of the yard, to open on next time. */
const copied = (page) => page.waitForFunction((k) => !!localStorage.getItem(k), COPY);
/** The yard as the server has it now. (`db` waits for everything to be sent first, which can't happen with no signal.) */
const onServer = ({ home }) => call(`db?yard=${home.yard}`);
const say = async (page, words) => {
  await page.getByLabel('Write a message').fill(words);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
};
const said = (chat, n) => chat.messages.slice(-n).map((m) => m.body);
const chatWith = (yard, owner) => yard.threads.find((t) => t.ownerId === owner);

/* ---------- Opening it ---------- */

test('opens at once on what it showed last, then catches up', async ({ go, prep, see, gone, signal, page }) => {
  const SLOW = 2000;
  await go('/noticeboard');
  await copied(page);
  await signal.weak(SLOW);
  await prep((yard) => {
    yard.updates.unshift({ id: 'up_new', title: 'Water back on', body: 'All mended.', date: day(0), pinned: false });
  });
  const started = Date.now();
  await page.reload();
  await see(/New hay delivery/);
  const took = Date.now() - started;
  ok(took < SLOW, `took ${took} ms, so it waited for the server`);
  await gone('Water back on');
  await see('Water back on', SOON);
  await gone(/signal/);
});

test('no signal at the start: shows the yard as it was, and says when', async ({ go, see, gone, signal, page }) => {
  await go('/yard/horses');
  await copied(page);
  await signal.off();
  await page.reload();
  await see('Bramble');
  await see(/^No signal\. Showing the yard as it was at \d\d:\d\d\./, SOON);
  await signal.on();
  await gone(/No signal/, SOON);
  await gone('Back online'); // nothing was waiting to be sent, so there's nothing to say
});

test('no signal at the start with nothing kept: says so, and opens by itself', async ({ go, see, signal, path }) => {
  await signal.off();
  await go('/yard');
  await see(UNREACHABLE, SOON);
  same(path(), '/yard', 'stays put');
  await signal.on();
  await see(TODAY, SOON);
});

test('…and Try again doesn’t wait', async ({ go, tap, see, signal }) => {
  await signal.off();
  await go('/yard');
  await see(UNREACHABLE, SOON);
  await wait(3500); // it leaves longer between tries as it goes on
  await signal.on();
  const started = Date.now();
  await tap('Try again');
  await see(TODAY);
  ok(Date.now() - started < 2500, `took ${Date.now() - started} ms`);
});

test('…and Log out works from there', async ({ go, tap, see, signal, page }) => {
  await signal.off();
  await go('/yard');
  await see(UNREACHABLE, SOON);
  await tap('Log out');
  await see(WELCOME);
  same(await kept(page, SIGN_IN), null, 'signed out');
});

test('a sign-in that has run out, with no signal, is not a log-out', async ({ go, see, gone, signal, page, path }) => {
  await go('/yard/horses');
  await copied(page);
  await page.evaluate((k) => {
    const signIn = JSON.parse(localStorage.getItem(k));
    signIn.expires_at = Math.floor(Date.now() / 1000) - 500;
    localStorage.setItem(k, JSON.stringify(signIn));
  }, SIGN_IN);
  await signal.off();
  await page.reload();
  await see('Bramble');
  await wait(6500); // long enough for it to have given up on renewing it
  await see('Bramble');
  await see(/(Weak|No) signal/, SOON);
  same(path(), '/yard/horses', 'still there');
  await signal.on();
  await gone(/(Weak|No) signal/, SOON);
  ok(JSON.parse(await kept(page, SIGN_IN)).expires_at > Date.now() / 1000, 'renewed');
});

/* ---------- Changes made with no signal ---------- */

test('a change with no signal is kept through closing the app, and goes later', async ({
  api,
  go,
  tap,
  see,
  signal,
  db,
  page,
}) => {
  await go('/requests');
  await copied(page);
  await signal.off();
  await tap('Accept');
  await see(/Your change will be saved when it’s back/, SOON);
  await see('Accepted. Olivia will be told when there’s signal');
  await page.reload();
  await see(/Your change will be saved when it’s back/, SOON);
  same((await onServer(api)).careRequests[0].status, 'Sent', 'not sent yet');
  await signal.on();
  await see('Back online. Everything’s saved', SOON);
  const { careRequests, notifications } = await db();
  same(careRequests[0].status, 'Accepted', 'saved');
  const told = notifications.filter((n) => n.userId === 'u_olivia' && /accepted/i.test(n.title + n.body));
  same(told.length, 1, 'times Olivia was told');
});

test('several changes with no signal all go, in order', async ({ go, tap, see, signal, db, page }) => {
  await go('/thread/u_olivia');
  await signal.off();
  for (const words of ['One', 'Two', 'Three']) await say(page, words);
  await see(/Your 3 changes will be saved/, SOON);
  await signal.on();
  await tap('Try again');
  await see(/^Back online/, SOON);
  same(said(chatWith(await db(), 'u_olivia'), 3), ['One', 'Two', 'Three'], 'messages');
});

test('two tabs with no signal both keep their changes', async ({ go, signal, db, page, context, home }) => {
  await go('/thread/u_olivia');
  const second = await context.newPage();
  await second.goto(`/thread/${home.map.u_james}`);
  await second.getByLabel('Write a message').waitFor();
  await wait(800);
  await signal.off();
  await say(page, 'From tab one');
  await say(second, 'From tab two');
  await wait(400);
  same(JSON.parse(await kept(page, UNSENT)).length, 2, 'both kept');
  await second.close();
  await page.reload();
  await wait(500);
  await signal.on();
  await page.waitForFunction((k) => !localStorage.getItem(k), UNSENT, { timeout: 14000 });
  const yard = await db();
  same(
    ['u_olivia', 'u_james'].map((who) => said(chatWith(yard, who), 1)[0]),
    ['From tab one', 'From tab two'],
    'both sent',
  );
});

test(
  'a change the server refuses is taken back, and only that one',
  { tag: ['@refusals-expected', '@errors-expected'] },
  async ({ go, tap, fill, see, gone, signal, db, page }) => {
    await sql(`
    create or replace function public.test_no() returns trigger language plpgsql as $$
    begin
      if new.data::text like '%REFUSEME%' then raise exception 'Not that one, thank you.' using errcode = '42501'; end if;
      return new;
    end $$;
    create or replace trigger a_test_no before insert or update on public.records
      for each row execute function public.test_no();
  `);
    await go('/thread/u_olivia');
    await copied(page);
    await signal.off();
    await say(page, 'Before');
    await go('/notice');
    await fill('Headline', 'REFUSEME');
    await tap('Post it');
    await go('/thread/u_olivia');
    await see('Before', { exact: true });
    await say(page, 'After');
    await see(/Your 3 changes/, SOON);
    await signal.on();
    await see('Your last change couldn’t be saved. Not that one, thank you.', SOON);
    const yard = await db();
    same(said(chatWith(yard, 'u_olivia'), 2), ['Before', 'After'], 'the others are saved');
    ok(!yard.updates.some((u) => u.title === 'REFUSEME'), 'not on the server');
    await tap('OK', { exact: true });
    await go('/noticeboard');
    await see(/New hay delivery/);
    await gone('REFUSEME');
  },
);

test(
  'a lesson someone else took while there was no signal',
  { tag: '@olivia' },
  async ({ api, go, tap, see, signal, prep, db }) => {
    await go('/lessons?date=' + day(LESSONS));
    const { id } = (await onServer(api)).lessons.find((l) => l.date === day(LESSONS) && !l.booking);
    await signal.off();
    await tap('Book', { exact: true });
    await tap('Flat', { role: 'radio', exact: true });
    await tap('Book it');
    await see(/will be saved when it’s back/, SOON);
    await prep((yard) => {
      yard.lessons.find((l) => l.id === id).booking = { ownerId: 'u_james', horseId: 'h_monty', style: 'Flat', at: 'then' };
    });
    await signal.on();
    await see(/Someone else booked that lesson just before you\. Pick another time\./, SOON);
    same((await db()).lessons.find((l) => l.id === id).booking.ownerId, 'u_james', 'whose it is');
  },
);

test('a weak signal says so after a while, not at once', async ({ go, tap, see, gone, signal }) => {
  await go('/requests');
  await wait(1200);
  await signal.weak(7500);
  await tap('Accept');
  await wait(2500);
  await gone(/signal/); // too soon to worry anyone
  await see(/^Weak signal\. Still saving…/, SOON);
  await gone(/Weak signal/, { timeout: 25000 });
});

/* ---------- Logging out and leaving ---------- */

test(
  'logging out with something unsaved asks first, then leaves nothing behind',
  { tag: '@errors-expected' },
  async ({ api, go, tap, see, signal, page }) => {
    await go('/requests');
    await copied(page);
    await signal.off();
    await tap('Accept');
    await see(/will be saved when it’s back/, SOON);
    await go('/profile');
    await tap('Log out', { role: 'link' });
    await see(/hasn’t been saved yet/);
    await tap('Log out anyway');
    await see(WELCOME);
    for (const key of [SIGN_IN, COPY, UNSENT]) same(await kept(page, key), null, key);
    await signal.on();
    await wait(2500);
    same((await onServer(api)).careRequests[0].status, 'Sent', 'never sent');
  },
);

test('logging out here leaves the other phone signed in', async ({ go, tap, see, other, page, home }) => {
  await go('/profile');
  await copied(page);
  const theirs = await other('u_yard', '/yard');
  await tap('Log out', { role: 'link' });
  await see(WELCOME);
  same(await kept(page, COPY), null, 'copy of the yard');
  const asked = (await call(`asked?users=${home.map.u_yard}`)).map((a) => a.what).filter((what) => /logout/.test(what));
  ok(asked.length && asked.every((what) => /scope=local/.test(what)), `only this phone: ${asked}`);
  await theirs.page.reload();
  await theirs.see(TODAY);
});

test(
  'leaving a yard with no signal says why, and stays',
  { tag: '@olivia' },
  async ({ api, go, tap, answer, see, signal, path, arrive }) => {
    const inYard = async () => (await onServer(api)).users.some((u) => u.id === 'u_olivia');
    const leave = async () => {
      await tap('Leave Willowbrook Farm', { role: 'link' });
      await answer('Leave yard');
    };
    await go('/profile');
    await signal.off();
    await leave();
    await see('Can’t reach Hoof & Home. Check your signal and try again.', SOON);
    same(path(), '/profile', 'still there');
    await signal.on();
    await wait(2500);
    ok(await inYard(), 'still in the yard');
    await leave();
    await arrive('/join');
    ok(!(await inYard()), 'gone now');
  },
);

test(
  'taken out of the yard while it’s open',
  { tag: ['@james', '@errors-expected'] },
  async ({ go, tap, see, gone, arrive, other, page, home, db }) => {
    await go('/owner');
    await see(TODAY);
    const yard = await other('u_yard', '/yard-settings?tab=Users');
    await yard.tap('More for James Carter');
    await yard.tap('Remove from the yard');
    await yard.tap('Give 7 days’ notice');
    await yard.db();
    // His phone hears of it, and says so, long before the time is up.
    await see('You’re being removed from Willowbrook Farm', SOON);
    await db();
    await sql(
      `update public.records set data = jsonb_set(data, '{notice,until}', '"2000-01-01"') where yard_id = '${home.yard}' and id = '${home.map.u_james}' and kind = 'users'`,
    );
    await see('Join the yard', SOON);
    await arrive('/join');
    await see(/^You’re no longer in Willowbrook Farm\./);
    same(await kept(page, COPY), null, 'copy of the yard');
    await tap('OK', { exact: true });
    await page.reload();
    await see('Join the yard');
    await gone('Monty');
  },
);

/* ---------- Two people at once ---------- */

test('two people writing in the same chat at once', async ({ api, go, other, db }) => {
  await go('/thread/u_olivia');
  const olivia = await other('u_olivia', '/thread/u_olivia');
  for (const phone of [api, olivia]) await phone.signal.weak(150);
  for (const n of [1, 2, 3]) await Promise.all([say(api.page, `Yard ${n}`), say(olivia.page, `Olivia ${n}`)]);
  for (const phone of [api, olivia])
    for (const words of ['Yard 1', 'Yard 3', 'Olivia 1', 'Olivia 3']) await phone.see(words, SOON);
  await olivia.db(); // hers have all gone too
  const all = ['Olivia 1', 'Olivia 2', 'Olivia 3', 'Yard 1', 'Yard 2', 'Yard 3'];
  same(said(chatWith(await db(), 'u_olivia'), 6).sort(), all, 'all six');
});

test('two people writing in a barn group at once', { tag: '@olivia' }, async ({ api, go, other, db }) => {
  await go('/group/Top%20Barn');
  const tom = await other('u_staff', '/group/Top%20Barn');
  for (const phone of [api, tom]) await phone.signal.weak(150);
  for (const n of [1, 2]) await Promise.all([say(api.page, `Olivia ${n}`), say(tom.page, `Tom ${n}`)]);
  await tom.see('Olivia 2', SOON);
  await api.see('Tom 2', SOON);
  await tom.db();
  const group = (await db()).barnGroups.find((g) => g.barn === 'Top Barn');
  same(said(group, 4).sort(), ['Olivia 1', 'Olivia 2', 'Tom 1', 'Tom 2'], 'all four');
});

test('someone else’s change shows by itself', { tag: '@olivia' }, async ({ go, see, other }) => {
  await go('/noticeboard');
  const yard = await other('u_yard', '/notice');
  await yard.fill('Headline', 'Gate code changed');
  await yard.tap('Post it');
  await see('Gate code changed', SOON);
});

test(
  '…and still does after a trip to another yard and straight back',
  { tag: '@olivia' },
  async ({ go, tap, see, other, oakfield, home, page }) => {
    const me = home.map.u_olivia;
    const { id } = await oakfield();
    await sql(`
    insert into public.memberships (yard_id, user_id, role) values ('${id}', '${me}', 'owner');
    insert into public.records (yard_id, kind, id, data)
      select '${id}', kind, id, data from public.records where yard_id = '${home.yard}' and kind = 'users' and id = '${me}';
  `);
    // The last of hearing about the first yard takes a while to stop, and mustn't take the new one with it.
    await call('goodbye?ms=2500');
    await go('/profile');
    await tap(/^Oakfield Livery/, { role: 'link' });
    await see(/Oakfield Livery · /);
    await page.getByRole('button', { name: 'Settings' }).filter({ visible: true }).first().click();
    await tap(/^Willowbrook Farm/, { role: 'link' });
    await see(/Willowbrook Farm · /);
    await wait(4000);
    await call('goodbye?ms=0');
    await page.getByText('Winter turnout').filter({ visible: true }).first().click();
    await see(/New hay delivery/);
    const yard = await other('u_yard', '/notice');
    await yard.fill('Headline', 'Farrier running late');
    await yard.tap('Post it');
    await see('Farrier running late', SOON);
  },
);

test('your own change doesn’t load the whole yard again', async ({ go, tap, db, home }) => {
  await go('/requests');
  await wait(1500);
  const since = Date.now();
  await tap('Accept');
  await wait(2500);
  const asked = (await call(`asked?since=${since}&users=${home.map.u_yard}`)).map((a) => a.what);
  ok(
    asked.some((what) => /PATCH/.test(what)),
    `saved: ${asked}`,
  );
  ok(!asked.includes('GET /rest/v1/records'), `loaded it again: ${asked}`);
  same((await db()).careRequests[0].status, 'Accepted', 'request');
});

test('two devices on invoice day make one set', async ({ prep, signal, other, db, page }) => {
  const month = day(0).slice(0, 7);
  const today = Math.min(28, new Date().getDate());
  await prep((yard) => {
    yard.yard.autoInvoice = { on: true, day: today, dueDays: 14, send: true, extras: true, startFrom: month };
    yard.invoices = yard.invoices.filter((i) => i.period !== month);
  });
  await signal.weak(200);
  const [theirs] = await Promise.all([other('u_yard', '/yard'), page.goto('/yard')]);
  await wait(5000);
  await theirs.db();
  const owners = (await db()).invoices.filter((i) => i.period === month).map((i) => i.ownerId);
  ok(owners.length > 0, 'made');
  same(new Set(owners).size, owners.length, 'one each');
});

/** Olivia asks for something, and it gets there. */
const askToKeepIn = async ({ go, tap, db, page }) => {
  await go('/care-request?horse=h_bramble');
  await page.getByRole('checkbox', { name: /^Keep in/ }).click();
  await tap('Send to the yard');
  const yard = await db();
  same(yard.careRequests.at(-1).keepIn, true, 'the request got there');
  return yard;
};

test('someone joining doesn’t get in the way of anyone’s requests', { tag: '@olivia' }, async ({ api, codes }) => {
  const id = crypto.randomUUID();
  await sql(`
    insert into auth.users (id, email, password, email_confirmed_at) values ('${id}', 'new-${id}@x.test', 'x', now());
    begin;
    select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true);
    select public.join_yard('${codes.staff}', 'Nell New', '07700 900000');
    commit;
  `);
  const yard = await askToKeepIn(api);
  ok(
    yard.users.some((u) => u.name === 'Nell New'),
    'joined',
  );
});

test('…nor do two people adding things at the same moment', { tag: '@olivia' }, async ({ api, home }) => {
  const event = (id) => JSON.stringify({ id, title: id, kind: 'Yard', date: '2030-01-01', time: '10:00' });
  // Both think they're the fiftieth in the list.
  const rows = ['tie1', 'tie2'].map((id) => `('${home.yard}', 'events', '${id}', '${event(id)}', 50)`);
  await sql(`insert into public.records (yard_id, kind, id, data, pos) values ${rows}`);
  await askToKeepIn(api);
});
