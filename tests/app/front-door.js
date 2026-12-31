// The way in: looking round, signing up as each kind of person, logging in, and having more than one yard.
const { test, ok, same, call, sql, wait } = require('../support/helpers');

const GOOD = 'a good password';
/** An email address nobody has used. */
const someone = (name) => `${name}.${Math.random().toString(36).slice(2, 9)}@example.com`;
const signUp = async ({ fill, tap }, name, email, press = 'Create my account') => {
  await fill('Your name', name);
  await fill('Email', email);
  await fill('Password', GOOD);
  await tap(press);
};
const logIn = async ({ fill, tap }, email, password) => {
  await fill('Email', email);
  await fill('Password', password);
  await tap('Log in', { exact: true });
};
const emailOf = async (home, who) => {
  if (!home) return `${who.slice(2)}@example.com`;
  const [person] = await sql(`select email from auth.users where id = '${home.map[who]}'`);
  return person.email;
};
/** A yard someone has just set up, by its name. On the sample it's in the browser beside the others. */
const yardCalled = async (name, home, page) => {
  if (home) {
    const [yard] = await sql(
      `select id from public.yards where settings ->> 'name' = '${name}' order by created_at desc limit 1`,
    );
    return call(`db?yard=${yard.id}`);
  }
  const all = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('hoofandhome:yard:'))
      .map((k) => JSON.parse(localStorage.getItem(k))),
  );
  return all.find((y) => y.yard.name === name);
};

/* ---------- Looking round ---------- */

test('looking round before the horses are fed: nobody’s written from later on', { tag: '@sample' }, async ({ go, db, page }) => {
  const [six, nine] = [6, 9].map((hour) => new Date(new Date().setHours(hour, 0, 0, 0)));
  for (const time of [six, nine]) {
    await page.clock.install({ time });
    await go('/yard');
    await page.evaluate(() => localStorage.clear());
    await go('/yard');
    const { threads } = await db();
    const now = await page.evaluate(() => new Date().toISOString());
    const later = threads.flatMap((t) => t.messages).filter((m) => m.at > now);
    same(
      later.map((m) => m.body),
      [],
      `not yet written at ${time.getHours()}`,
    );
    ok(
      threads.some((t) => t.messages.some((m) => m.fromId === t.ownerId && m.at > t.lastReadByYard)),
      'the yard has one to read',
    );
  }
});

test('look round, swap sides, then get started', { tag: '@nobody' }, async ({ go, tap, see, gone, arrive }) => {
  await go('/');
  await see('The whole yard, in one place');
  await tap('Look round a sample yard');
  await arrive('/yard');
  await see(/^Good /);
  await see('yard owner');
  await tap(/^Sample yard, seen as a yard owner/);
  await tap(/^Horse owner:/);
  await arrive('/owner');
  await tap(/^Sample yard, seen as a horse owner/);
  await tap(/^Yard staff:/);
  await arrive('/yard');
  await gone('Billing');
  await tap(/^Sample yard/);
  await tap('Leave', { exact: true });
  await arrive('/');
  await gone('Sample yard as');
  await tap('Look round a sample yard');
  await see(/^Good /);
  await tap('Get started');
  await arrive('/signup');
  await see('I run a yard');
});

test('looking round isn’t signing in', { tag: '@nobody' }, async ({ go, tap, see, path, page }) => {
  await go('/');
  await tap('Look round a sample yard');
  await tap(/^Horses/, { role: 'tab' });
  await see('Bramble');
  await tap(/^Sample yard/);
  await tap('Leave', { exact: true });
  await page.reload();
  await see('The whole yard, in one place');
  same(path(), '/', 'not signed in');
});

/* ---------- Signing up ---------- */

test(
  'a new yard: what’s missing is said, then set up step by step',
  { tag: '@nobody' },
  async ({ api, go, tap, fill, value, see, gone, arrive, page, home }) => {
    const name = `Elm Farm ${Math.random().toString(36).slice(2, 7)}`;
    await go('/signup');
    await tap(/^I run a yard/, { role: 'radio' });
    await tap('Create my yard');
    await see('Add the name of your yard.');
    await see('Add your name.');
    await see('Add an email address, like name@example.com.');
    await see('Use at least 8 characters.');
    await fill('Your yard’s name', name);
    await gone('Add the name of your yard.');
    await signUp(api, 'Sam Elm', someone('sam'), 'Create my yard');
    await arrive('/setup/yard');
    same(await value('Yard name'), name, 'name filled in');
    await fill('Address', 'Elm Lane');
    await tap('Next', { exact: true });
    await see('Main Barn');
    await tap('Next', { exact: true });
    await fill('Account name', 'Elm Farm');
    await fill('Sort code', '010203');
    await fill('Account number', '12345678');
    await fill('Price of Full livery', '600');
    await tap('Next', { exact: true });
    await see('60 minutes');
    await tap('Next', { exact: true });
    await see('Invite your staff');
    await tap('Next', { exact: true });
    await see('Invite horse owners');
    await tap('Finish', { exact: true });
    await see(`${name} is ready`);
    await arrive('/yard');
    await see(/^Good .*, Sam/);
    await page.reload();
    await see(/^Good .*, Sam/);
    const { yard } = await yardCalled(name, home, page);
    same(
      [yard.address, yard.payment.sortCode, yard.liveryPrices.Full, yard.setupDone],
      ['Elm Lane', '01-02-03', 600, true],
      'all saved',
    );
  },
);

test(
  'a new yard that skips set-up gets a list on Today',
  { tag: '@nobody' },
  async ({ api, go, tap, fill, see, gone, arrive, page }) => {
    await go('/signup');
    await tap(/^I run a yard/, { role: 'radio' });
    await fill('Your yard’s name', 'Ash Farm');
    await signUp(api, 'Pat Ash', someone('pat'), 'Create my yard');
    await arrive('/setup/yard');
    await tap('Finish later');
    await tap('Got it');
    await see('Get your yard ready');
    await arrive('/yard');
    await tap('How owners pay you, still to do', { role: 'link' });
    await fill('Account name', 'Ash');
    await fill('Sort code', '010203');
    await fill('Account number', '12345678');
    await tap('Done', { exact: true });
    await arrive('/yard');
    await page.getByRole('link', { name: 'How owners pay you, done' }).waitFor();
    await tap('Hide this list');
    await gone('Get your yard ready');
    await see('Invite your horse owners');
  },
);

test(
  'a horse owner from an invite link: account, horse, home',
  { tag: '@nobody' },
  async ({ api, go, tap, fill, value, see, arrive, codes, home, db }) => {
    await go(`/signup?code=${codes.owner}`);
    await see('Join your yard');
    same(await value('Yard code'), codes.owner, 'code filled in');
    await signUp(api, 'Nina West', someone('nina'));
    await arrive('/setup/horse');
    await fill('Name', 'Clover');
    for (let step = 1; step < 6; step++) await tap('Next');
    await tap('Finish', { exact: true });
    await see('Clover is all set up');
    await go('/owner');
    await see('Clover');
    const yard = await db();
    const clover = yard.horses.find((h) => h.name === 'Clover');
    const nina = yard.users.find((u) => u.id === clover?.ownerId);
    same([nina?.name, nina?.role], ['Nina West', 'owner'], 'on the yard’s list');
    if (home)
      ok(
        yard.notifications.some((n) => n.userId === 'u_yard' && /Nina/.test(n.title + n.body)),
        'yard told',
      );
  },
);

test(
  'staff with their code; a wrong one is said',
  { tag: '@nobody' },
  async ({ api, go, tap, fill, value, see, gone, arrive, path, codes, home }) => {
    await go('/signup');
    await tap(/^I work at a yard/, { role: 'radio' });
    await fill('Staff code', codes.owner);
    await signUp(api, 'Kit North', someone('kit'));
    await see(/^Staff codes start with STAFF-/);
    await fill('Staff code', 'staff 000000');
    await tap('Create my account');
    await see(/No yard has that code/);
    if (home) {
      // Their account is made by now, so it's only the code that's asked for again.
      ok(/^\/join\?/.test(path()), path());
      same(await value('Yard code'), 'STAFF 000000', 'still there to put right');
      await fill('Yard code', codes.staff);
      await tap('Join the yard');
    } else {
      await fill('Staff code', codes.staff);
      await tap('Create my account');
    }
    await arrive('/yard');
    await see(/^Good .*, Kit/);
    await gone('Billing');
  },
);

test('no code yet: account first, yard later', { tag: '@nobody' }, async ({ api, go, tap, fill, see, arrive, page, codes }) => {
  await go('/signup');
  await tap(/^I keep a horse/, { role: 'radio' });
  await see('Yard not using Hoof & Home yet?');
  await signUp(api, 'Lou East', someone('lou'));
  await arrive('/join');
  await see('Hi Lou');
  await fill('Yard code', 'NOTAYARD');
  await tap('Join the yard');
  await see(/No yard has that code/);
  await page.reload();
  await see('Hi Lou');
  await fill('Yard code', codes.owner.toLowerCase());
  await tap('Join the yard');
  await arrive('/setup/horse');
});

test('an email that’s taken', { tag: ['@server', '@nobody', '@errors-expected'] }, async ({ api, go, see, home, codes }) => {
  await go(`/signup?code=${codes.owner}`);
  await signUp(api, 'Olivia Two', await emailOf(home, 'u_olivia'));
  await see(/already/i);
});

test(
  'an email to confirm first',
  { tag: ['@server', '@nobody', '@errors-expected'] },
  async ({ api, go, tap, see, arrive, codes }) => {
    const email = someone('needs-confirming'); // the stand-in server knows what that means
    await go(`/signup?code=${codes.owner}`);
    await signUp(api, 'Ali South', email);
    await see('Check your email');
    await see(email);
    await tap('Go to log in');
    await logIn(api, email, GOOD);
    await see(/^Confirm your email address first/);
    await sql(`update auth.users set email_confirmed_at = now() where email = '${email}'`);
    await go('/login?confirmed=1');
    await see('Your email is confirmed. Log in to carry on.');
    await logIn(api, email, GOOD);
    await see(/^Good .*, Ali/);
    await arrive('/owner');
  },
);

/* ---------- Logging in and out ---------- */

test(
  'log in, wrong password, log out',
  { tag: ['@nobody', '@errors-expected'] },
  async ({ api, go, tap, fill, see, arrive, page, home }) => {
    await go('/login');
    await logIn(api, await emailOf(home, 'u_olivia'), 'not this one');
    await see(/^That email and password don’t match/);
    await fill('Password', 'hoofandhome');
    await page.keyboard.press('Enter');
    await see(/^Good .*, Olivia/);
    await arrive('/owner');
    await go('/profile');
    await tap(home ? 'Log out' : 'Leave the sample yard', { role: 'link' });
    await see('The whole yard, in one place');
    await arrive('/');
    await page.goto('/owner');
    await see('Get started');
    await arrive('/');
  },
);

test(
  'forgotten password: a code by email',
  { tag: ['@server', '@nobody', '@errors-expected'] },
  async ({ go, tap, fill, see, home }) => {
    await go('/login');
    await tap('Forgotten it?');
    await fill('Email', await emailOf(home, 'u_james'));
    await tap('Email me a code');
    await fill('Code from the email', '999999');
    await fill('New password', 'brand new one');
    await tap('Set new password');
    await see(/^That code isn’t right/);
    await fill('Code from the email', '123456'); // the one the stand-in server always takes
    await tap('Set new password');
    await see(/^Good .*, James/);
    const [{ password }] = await sql(`select password from auth.users where id = '${home.map.u_james}'`);
    same(password, 'brand new one', 'changed');
  },
);

/* ---------- More than one yard ---------- */

test('a second yard, and swapping between them', { tag: '@olivia' }, async ({ go, tap, fill, see, arrive, page, oakfield }) => {
  const other = await oakfield();
  await go('/profile');
  await tap(/^Join another yard/, { role: 'link' });
  await see('Add another yard');
  await fill('Yard code', other.owner);
  await tap('Join the yard');
  await arrive('/setup/horse');
  await go('/owner');
  await see(/Oakfield Livery · /);
  await go('/profile');
  await tap(/^Willowbrook Farm/, { role: 'link' });
  await see(/Willowbrook Farm · /);
  await arrive('/owner');
  await see('Bramble');
  await page.reload();
  await see(/Willowbrook Farm · /);
});

test('an invite to another yard, while logged in', { tag: '@olivia' }, async ({ go, tap, value, see, arrive, codes, home }) => {
  await go('/signup?code=OTHER-1');
  await arrive('/join?code=OTHER-1');
  same(await value('Yard code'), 'OTHER-1', 'filled in');
  await go(`/signup?code=${codes.owner}`);
  if (home) {
    // This phone hasn't seen the yard's code yet, so it can't tell she's in it.
    await arrive(`/join?code=${codes.owner}`);
    await tap('Join the yard');
    await see(/already joined this yard/);
  }
  await arrive('/owner');
  await go(`/signup?code=${codes.owner}`);
  await arrive('/owner');
});

test(
  'the invite again, once joined: back to that yard, whichever was open',
  { tag: '@nobody' },
  async ({ api, go, tap, fill, see, arrive, codes, home }) => {
    await go(`/signup?code=${codes.owner}`);
    await signUp(api, 'Nina West', someone('nina'));
    await arrive('/setup/horse');
    await go(`/signup?code=${codes.owner}`);
    await arrive('/owner');
    await see(/Willowbrook Farm · /);
    if (!home) return;
    await go('/join');
    await see('Add another yard');
    await tap('I run a yard', { role: 'tab' });
    await fill('Your yard’s name', 'West Farm');
    await tap('Set up my yard');
    await arrive('/setup/yard');
    await go(`/signup?code=${codes.owner}`);
    await arrive('/owner');
    await see(/Willowbrook Farm · /);
  },
);

/* ---------- Hoof & Home's own page ---------- */

test('the admin page, for an admin', { tag: '@server' }, async ({ go, tap, see, page, home }) => {
  await sql(`insert into public.app_admins (user_id) values ('${home.map.u_yard}') on conflict do nothing`);
  await go('/profile');
  await tap(/^Admin/, { role: 'link' });
  await see('New this week');
  for (const list of ['Yards', 'Horses', 'People']) await tap(list, { role: 'tab', exact: true });
  await page.getByPlaceholder('Search name, email or phone').fill('Harriet');
  await see(/^\d+ of \d+ people$/);
  await see(/^harriet\..*@willowbrook\.example/);
});

/* ---------- Policies and cookies ---------- */

test('the policies open from the start and from sign-up', { tag: '@nobody' }, async ({ go, tap, text, arrive }) => {
  await go('/');
  await tap('Privacy & cookies', { role: 'link' });
  await arrive('/policy?doc=privacy');
  ok((await text()).length > 1500, 'there’s a policy');
  await go('/signup?code=X');
  await tap('terms of use', { role: 'link' });
  await arrive('/policy?doc=terms');
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [1280, 640],
])
  test(`cookies: asked once, hides nothing, can be changed, ${width} wide`, { tag: '@nobody' }, async ({ browser }) => {
    // Everyone else has answered this before their test starts, so this is a visit of its own.
    const small = width < 700;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: small, hasTouch: small });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const asked = [];
    await page.route(/clarity\.ms/, (r) => {
      asked.push(r.request().url());
      return r.abort();
    });
    const open = async () => {
      await page.goto('/');
      await page.getByText('The whole yard, in one place').first().waitFor();
      await wait(400);
    };
    const box = page.getByRole('region', { name: 'Cookie choice' });
    const top = async () => (await box.boundingBox()).y;

    await open();
    await box.waitFor();
    for (const name of ['Get started', 'Log in', 'Look round a sample yard']) {
      const button = page.getByRole('button', { name, exact: true }).first();
      await button.scrollIntoViewIfNeeded();
      const seen = await button.boundingBox();
      if (seen.y + seen.height > (await top())) await page.mouse.wheel(0, 60);
      await wait(100);
      const at = await button.boundingBox();
      const [end, start] = [Math.round(at.y + at.height), Math.round(await top())];
      ok(end <= start + 1, `${name} is behind the cookie box: it ends at ${end}, and the box starts at ${start}`);
    }
    const headline = await page.getByText('The whole yard,').first().boundingBox();
    ok(headline.height < (width >= 1000 ? 145 : 105), `the headline takes two lines, not ${headline.height}`);
    same(asked.length, 0, 'nothing loaded before a yes');
    await box.getByRole('button', { name: 'Reject' }).click();
    await box.waitFor({ state: 'detached' });
    await open();
    same(await box.count(), 0, 'not asked again');
    same(asked.length, 0, 'still nothing loaded');
    await page.getByRole('link', { name: 'Cookie settings' }).last().click();
    await box.getByRole('button', { name: 'Accept' }).click();
    await box.waitFor({ state: 'detached' });
    await wait(200);
    ok(asked.length > 0, 'loads after a yes');
    await context.close();
  });
