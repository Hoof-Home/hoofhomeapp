// The yard's day: requests, visits, events, the arenas, notices and what needs attention, with everyone told about it who
// should be, and nobody told twice.
const { test, ok, same, day, label, NO_LESSONS } = require('../support/helpers');

const OWNERS = ['u_olivia', 'u_james', 'u_sophie'];
/** How many times someone's been told something with these words in it. */
const told = (yard, who, words) =>
  yard.notifications.filter((n) => n.userId === who && words.test(`${n.title} | ${n.body}`)).length;
const lastMessage = (yard, who) => yard.threads.find((t) => t.ownerId === who)?.messages.at(-1)?.body ?? '';
const byId = (list, id) => list.find((x) => x.id === id);
/** Picks a day in the diary's calendar, which only shows this week until it's asked for the month. */
const pick = async ({ tap }, n) => {
  await tap(/Show the whole month$/);
  if (day(n).slice(0, 7) !== day(0).slice(0, 7)) await tap('Next month');
  await tap(new RegExp(`^${label(n)} `));
};

/* ---------- Requests ---------- */

test('accept a request, undo, staff accept it, mark it done', async ({ go, tap, see, db, as }) => {
  const request = (yard) => byId(yard.careRequests, 'cr1');
  await go('/requests');
  await tap('Accept');
  await see('Accepted. Olivia has been told');
  let yard = await db();
  same([request(yard).status, request(yard).acceptedBy], ['Accepted', 'u_yard'], 'accepted');
  same(told(yard, 'u_olivia', /accepted/i), 1, 'told');
  await tap('Undo');
  yard = await db();
  same(request(yard).status, 'Sent', 'back to new');
  same(told(yard, 'u_olivia', /accepted/i), 0, 'notice taken back');
  await as('u_staff', '/requests');
  await tap('Accept');
  await tap('Done', { exact: true });
  await see(/Marked done/);
  yard = await db();
  same([request(yard).status, request(yard).handledBy], ['Done', 'u_staff'], 'done');
  same(told(yard, 'u_olivia', /request done/), 1, 'told it’s done');
  await as('u_olivia', '/request?id=cr1');
  await see('Done by');
  await see(/Tom/);
});

test('yard says no with a reason, the owner sees why and isn’t charged', async ({ go, tap, fill, see, db, as }) => {
  await go('/requests?date=' + day(1));
  await see('Bag of hard feed');
  const { id } = (await db()).serviceRequests.find((r) => r.status === 'Requested');
  await tap('Can’t do it');
  await fill('Reason', 'Out of stock until Tuesday');
  await tap('Tell Olivia');
  await see(/Olivia has been told why/);
  const yard = await db();
  const { status, reason } = byId(yard.serviceRequests, id);
  same([status, reason], ['Cancelled', 'Out of stock until Tuesday'], 'cancelled');
  same(told(yard, 'u_olivia', /Out of stock/), 1, 'told why');
  await as('u_olivia', '/request?id=' + id);
  await see('“Out of stock until Tuesday”');
  await see('You won’t be charged');
});

test('marked as not done: the owner is told', async ({ go, tap, answer, see, db, prep }) => {
  await prep((yard) => {
    Object.assign(yard.careRequests[0], { status: 'Accepted', acceptedBy: 'u_staff' });
  });
  await go('/requests');
  await tap('Not done', { exact: true });
  await answer('Not done');
  await see(/Olivia has been told/);
  const yard = await db();
  same(yard.careRequests[0].status, 'Not done', 'status');
  same(told(yard, 'u_olivia', /not done/), 1, 'told');
});

test('yard note on a request stays with the yard', async ({ go, tap, see, as, gone, page }) => {
  const NOTE = 'Rug is in the drying room';
  await go('/requests');
  await tap(/^More for Pip/);
  await tap('Add a yard note');
  await page.getByRole('dialog').getByRole('textbox').fill(NOTE);
  await tap('Save note');
  await see(NOTE);
  await as('u_staff', '/requests');
  await see(NOTE);
  await as('u_olivia', '/request?id=cr1');
  await gone(NOTE);
});

test('owner tells the yard, changes it, withdraws it', { tag: '@olivia' }, async ({ go, tap, answer, fill, see, db, page }) => {
  const tick = (name) => page.getByRole('checkbox', { name }).click();
  await go('/care-request?horse=h_bramble');
  await tap('Day after');
  await tick(/^Keep in/);
  await tick(/^Something else/);
  await fill('What else?', 'Stable bandages off at noon');
  await tap('Send to the yard');
  await see(/You’ll hear when the yard accepts it/);
  let yard = await db();
  let r = yard.careRequests.find((x) => /bandages/.test(x.other));
  same([r.horseId, r.date, r.keepIn, r.status, r.ownerId], ['h_bramble', day(1), true, 'Sent', 'u_olivia'], 'sent');
  same(
    ['u_yard', 'u_staff'].map((who) => told(yard, who, /Bramble: request from Olivia/)),
    [1, 1],
    'the team is told',
  );
  await go('/request?id=' + r.id);
  await tap('Change', { exact: true });
  await tick(/^Keep in/);
  await tick(/^Evening haynet/);
  await tap('Send the change');
  yard = await db();
  r = byId(yard.careRequests, r.id);
  same([!!r.keepIn, r.haynetPM, r.status], [false, true, 'Sent'], 'changed');
  same(told(yard, 'u_yard', /changed a request/), 1, 'told it changed');
  await go('/request?id=' + r.id);
  await tap('Withdraw', { exact: true });
  await answer('Withdraw');
  await see('Request withdrawn');
  yard = await db();
  ok(!byId(yard.careRequests, r.id), 'gone');
  same(told(yard, 'u_staff', /withdrew a request/), 1, 'told it’s withdrawn');
});

test(
  'owner asks for two services, changes one, yard accepts and does it',
  { tag: '@olivia' },
  async ({ go, tap, answer, fill, see, db, page, as }) => {
    await go('/service-request?horse=h_pip');
    await page.getByRole('checkbox', { name: /^Rug change/ }).click();
    await page.getByRole('checkbox', { name: /^Bale of hay/ }).click();
    await tap('One more: Bale of hay');
    await fill('Notes for the yard', 'Leave it by the door');
    await see('£18.00');
    await tap(/^Send/);
    await see(/You’ll hear when the yard accepts/);
    let yard = await db();
    const asked = yard.serviceRequests.filter((r) => r.notes === 'Leave it by the door');
    const name = (r) => byId(yard.services, r.serviceId).name;
    same(
      asked.map((r) => [name(r), r.quantity ?? 1, r.status]).sort(),
      [
        ['Bale of hay', 2, 'Requested'],
        ['Rug change', 1, 'Requested'],
      ],
      'both sent',
    );
    same(told(yard, 'u_yard', /2 requests from Olivia/), 1, 'told once');
    const hay = asked.find((r) => name(r) === 'Bale of hay').id;
    await go('/request?id=' + hay);
    await see('£16.00');
    await tap('Change', { exact: true });
    await tap('One more: Bale of hay');
    await tap('Send the change');
    same(byId((await db()).serviceRequests, hay).quantity, 3, 'three now');
    await as('u_staff', '/request?id=' + hay);
    await tap('Accept');
    await tap('Done', { exact: true });
    const { status, invoiced } = byId((await db()).serviceRequests, hay);
    same([status, !!invoiced], ['Done', false], 'done, ready to bill');
    await as('u_olivia', '/request?id=' + hay);
    await see('Done', { exact: true });
  },
);

/** The extras the yard has put down itself, as [horse, how many, where it's got to]. */
const logged = (yard) =>
  yard.serviceRequests
    .filter((r) => r.loggedBy)
    .map((r) => [r.horseId, r.quantity ?? 1, r.status])
    .sort();

test('asked over a stable door: logged for two horses at once, both told, undone, then on their next invoices', async ({
  go,
  tap,
  see,
  gone,
  db,
  as,
  page,
}) => {
  const log = async () => {
    await go('/yard');
    await tap('Log an extra');
    await see('Choose a horse');
    for (const horse of ['Bramble', 'Monty']) await page.getByRole('checkbox', { name: horse, exact: true }).click();
    await see('Choose what it had');
    await page.getByRole('checkbox', { name: /^Rug change/ }).click();
    await tap('One more: Rug change');
    await see('£8.00');
    await tap('Log it');
    await see('Logged. It’s on their next invoices');
  };
  const both = [
    ['h_bramble', 2, 'Done'],
    ['h_monty', 2, 'Done'],
  ];
  const heard = (yard) =>
    ['u_olivia', 'u_james', 'u_sophie'].map((who) => told(yard, who, /: extra added \| .*£4\.00 on your next/));

  await log();
  let yard = await db();
  same(logged(yard), both, 'one each');
  same(heard(yard), [1, 1, 0], 'both owners told, and nobody else');
  await tap('Undo');
  yard = await db();
  same([logged(yard), heard(yard)], [[], [0, 0, 0]], 'undone, and nobody told');

  await log();
  await go('/invoice/new?ownerId=u_james');
  await see('2 × Rug change');
  await as('u_james', '/notifications');
  await tap(/Monty: extra added/, { role: 'link' });
  await see(/Harriet added this for you/);
  await see('£4.00');
  await gone('Accepted');
});

test(
  'staff log something still to do from a horse’s page, without seeing prices, then tick it off',
  { tag: '@staff' },
  async ({ go, tap, see, gone, fill, db, as, page }) => {
    await go('/horse/h_pip');
    await tap('Log an extra');
    await gone('Monty');
    await gone('£');
    const pip = page.getByRole('checkbox', { name: 'Pip', exact: true });
    await pip.click();
    await see('Monty'); // not that one, then: here's everybody
    await pip.click();
    await page.getByRole('checkbox', { name: 'Extra hay net', exact: true }).click();
    await page.getByRole('checkbox', { name: 'It’s already done' }).click();
    await fill('Note for the owner', 'Asked at the gate');
    await tap('Add to the list');
    await see('On your list for today');
    same(logged(await db()), [['h_pip', 1, 'Confirmed']], 'to do');
    await go('/requests');
    await see(/For Olivia Bennett · added by Tom/);
    await see('“Asked at the gate”');
    const { id } = (await db()).serviceRequests.find((r) => r.loggedBy);
    await go('/request?id=' + id);
    await tap('Done', { exact: true });
    same(logged(await db()), [['h_pip', 1, 'Done']], 'done');
    await as('u_olivia', '/owner/account');
    await see('Extra hay net');
  },
);

test('somebody added by hand, who’ll never open the app: logged, billed, and taken off when it’s a mistake', async ({
  prep,
  go,
  tap,
  answer,
  see,
  db,
  page,
}) => {
  await prep((yard) => {
    yard.users.push({ id: 'u_amy', role: 'owner', name: 'Amy Green' });
    yard.horses.push({
      ...byId(yard.horses, 'h_duchess'),
      id: 'h_nettle',
      name: 'Nettle',
      ownerId: 'u_amy',
      stableId: undefined,
    });
  });
  await go('/requests?date=' + day(-1));
  await tap('Log an extra');
  await page.getByRole('checkbox', { name: 'Nettle', exact: true }).click();
  await page.getByRole('checkbox', { name: /^Exercise/ }).click();
  await see('1 extra · Yesterday · on the next invoice');
  await tap('Log it');
  await see('Logged. It’s on Amy’s next invoice');
  const [{ id, date }] = (await db()).serviceRequests.filter((r) => r.loggedBy);
  same(date, day(-1), 'on the day it was done');
  await go('/invoice/new?ownerId=u_amy');
  await see('Exercise / lunge');
  await go('/request?id=' + id);
  await see('Added by');
  await tap('Take off');
  await answer('Take it off');
  await see('Taken off');
  const yard = await db();
  same(logged(yard), [], 'gone');
  same(told(yard, 'u_amy', /extra taken off \| .*won’t be charged/), 1, 'told, for if they ever join');
});

test('asked for in the app as well: it says it’s already down, so nobody pays twice', async ({ go, see, gone, page }) => {
  await go('/log-extra?horse=h_bramble&date=' + day(1));
  const feed = page.getByRole('checkbox', { name: /^Bag of hard feed/ });
  await feed.click();
  await see('Already down for tomorrow: Bag of hard feed for Bramble.');
  await feed.click();
  await page.getByRole('checkbox', { name: /^Rug change/ }).click();
  await see('1 extra · on the list for tomorrow');
  await gone(/Already down/);
});

test('logged by staff who’ve since left: it says the yard added it', async ({ prep, go, see, as }) => {
  await prep((yard) => {
    const one = { ...yard.serviceRequests[0], id: 'sr_left', date: day(0), notes: undefined, invoiced: false };
    yard.serviceRequests.push({ ...one, status: 'Confirmed', loggedBy: 'u_left' });
  });
  await go('/requests');
  await see(/For Olivia Bennett.* · added by the yard/);
  await as('u_olivia', '/request?id=sr_left');
  await see('The yard added this for you. If it doesn’t look right, message the yard.');
});

/* ---------- Visits ---------- */

test('farrier day: owners are told, add a horse, hear when it moves and when it’s off', async ({
  go,
  tap,
  answer,
  see,
  db,
  as,
  fill,
  page,
}) => {
  await go('/yard-visit');
  await fill('Name or practice', 'Sam Forge');
  await fill('Notes', 'Up to 8 horses');
  await tap('Add to the diary');
  await see('Your horse owners have been told');
  let yard = await db();
  const { id, kind, date } = yard.yardVisits.find((v) => v.practitioner === 'Sam Forge');
  same([kind, date], ['Farrier', day(1)], 'yard visit');
  same(
    OWNERS.map((who) => told(yard, who, /Farrier coming/)),
    [1, 1, 1],
    'each told once',
  );
  await as('u_olivia', '/yard-visit?id=' + id);
  await see('Do yours need seeing?');
  await fill('Note for the farrier', 'Front shoes only');
  await tap('Add', { exact: true });
  await see('Bramble added');
  const booked = (y) => y.visits.filter((v) => v.yardVisitId === id);
  const [visit] = booked(await db());
  same([visit.horseId, visit.notes, visit.practitioner], ['h_bramble', 'Front shoes only', 'Sam Forge'], 'on the list');

  await as('u_yard', '/yard-visit?id=' + id);
  await see('Horses to see (1)');
  await see(/Front shoes only/);
  await tap('More for this visit');
  await tap('Change this visit');
  await tap('Day after');
  await tap('Save changes');
  await see('The owners with horses on it have been told');
  yard = await db();
  same([byId(yard.yardVisits, id).date, booked(yard)[0].date], [day(2), day(2)], 'both moved');
  same([told(yard, 'u_olivia', /Bramble: farrier moved/), told(yard, 'u_james', /moved/)], [1, 0], 'only Olivia hears');
  await as('u_olivia', '/notifications');
  await see('Bramble: farrier moved');
  await see(new RegExp(`Sam Forge is now coming on ${label(2)}`));
  const twice = new RegExp(`Sam Forge is booked for Bramble on ${label(2)}`);
  same(told(await db(), 'u_olivia', twice), 0, 'not told twice about the new day');

  await as('u_yard', '/yard-visit?id=' + id);
  await tap('Remove', { exact: true });
  await see('Bramble taken off. Olivia has been told');
  const cancelled = (y) => told(y, 'u_olivia', /Bramble: farrier cancelled/);
  same(cancelled(await db()), 1, 'told it’s off');
  await tap('Undo');
  yard = await db();
  same([cancelled(yard), booked(yard).length], [0, 1], 'put back, and the notice taken back');
  await tap('More for this visit');
  await tap('Delete this visit');
  await see('and their owners are told');
  await answer('Delete');
  await see('Visit deleted. The owners have been told');
  yard = await db();
  same([!!byId(yard.yardVisits, id), booked(yard).length, cancelled(yard)], [false, 0, 1], 'gone and told');
  await tap('Undo');
  yard = await db();
  same([!!byId(yard.yardVisits, id), booked(yard).length, cancelled(yard)], [true, 1, 0], 'undo brings it all back');
});

test('yard books, moves and cancels the vet for James', async ({ go, tap, answer, see, db, fill }) => {
  await go('/horse/record?type=visit&id=h_monty');
  const was = (await db()).visits.map((v) => v.id);
  await tap('Vet', { role: 'radio', exact: true });
  await fill('Name or practice', 'Ashby Equine Vets');
  await tap('Save', { exact: true });
  await see('Visit added. James has been told');
  let yard = await db();
  const { id, horseId } = yard.visits.find((v) => !was.includes(v.id));
  same(horseId, 'h_monty', 'booked');
  same(told(yard, 'u_james', /Monty: vet booked/), 1, 'James told');
  await go('/visit?id=' + id);
  await tap('More for this visit');
  await tap('Change this visit');
  await tap('Day after');
  await tap(/^Save/);
  await see('Saved. James has been told');
  same(told(await db(), 'u_james', /Monty: vet moved/), 1, 'told it moved');
  await go('/visit?id=' + id);
  await tap('More for this visit');
  await tap('Delete this visit');
  await answer('Delete');
  await see('Visit deleted. James has been told');
  const cancelled = (y) => [!!byId(y.visits, id), told(y, 'u_james', /Monty: vet cancelled/)];
  same(cancelled(await db()), [false, 1], 'told it’s off');
  await tap('Undo');
  same(cancelled(await db()), [true, 0], 'undone');
});

test('an owner’s own visit only concerns them', { tag: '@olivia' }, async ({ go, tap, see, db }) => {
  await go('/horse/record?type=visit&id=h_pip');
  await tap('Physio', { role: 'radio', exact: true });
  await tap('Save', { exact: true });
  await see('Visit added');
  const yard = await db();
  ok(
    yard.visits.some((v) => v.horseId === 'h_pip' && v.kind === 'Physio' && !v.done),
    'added',
  );
  ok(!yard.notifications.some((n) => /physio/i.test(n.title)), 'nobody told');
});

test(
  'farrier paid: screenshot up, seen by the yard, taken off',
  { tag: '@olivia' },
  async ({ go, tap, answer, photo, see, db, as }) => {
    const proof = async () => byId((await db()).visits, 'vis1').paymentProof;
    await go('/visit?id=vis1');
    await photo('Upload payment screenshot');
    await see('Willowbrook Farm can see it’s paid', { timeout: 15000 });
    ok((await proof())?.image, 'kept');
    await as('u_yard', '/visit?id=vis1');
    await see(/Olivia uploaded this/);
    await as('u_olivia', '/visit?id=vis1');
    await tap('Remove', { exact: true });
    await answer('Remove');
    await see('Upload payment screenshot');
    ok(!(await proof()), 'gone');
  },
);

/* ---------- Events ---------- */

test('event: tell everyone, move it, call it off', async ({ go, tap, see, gone, db, fill }) => {
  const NAME = 'New Year hack';
  await go('/event/edit');
  await fill('What’s on?', NAME);
  await fill('Details', 'Meet at the gate.');
  await tap('Add to the diary');
  await see('In the diary, and everyone’s been told');
  let yard = await db();
  const { id, date, time } = yard.events.find((e) => e.title === NAME);
  same([date, time], [day(7), '10:00'], 'event');
  for (const who of OWNERS) ok(lastMessage(yard, who).startsWith(`New in the yard diary: ${NAME}`), `${who} messaged`);
  const notices = (y) => y.updates.filter((u) => u.title === NAME);
  same(notices(yard).length, 1, 'on the board');

  await go('/event/' + id);
  await tap('More for this event');
  await tap('Change this event');
  await gone('Tell everyone'); // nothing has changed yet
  await tap('Day after');
  await see('Tell everyone it’s changed');
  await tap('Save changes');
  await see('Saved, and everyone’s been told');
  yard = await db();
  same(byId(yard.events, id).date, day(8), 'moved');
  const now = `Changed in the yard diary: ${NAME} is now ${label(8)}, 10:00.`;
  ok(lastMessage(yard, 'u_james').includes(now), lastMessage(yard, 'u_james'));
  ok(notices(yard).length === 1 && notices(yard)[0].body.includes(label(8)), 'the notice is put right');

  await go('/event/' + id);
  await tap('More for this event');
  await tap('Delete this event');
  await see('Tell everyone it’s off');
  await tap('Delete event');
  await see('Event deleted, and everyone’s been told');
  yard = await db();
  same([!!byId(yard.events, id), notices(yard).length], [false, 0], 'gone, and off the board');
  ok(/New Year hack on .* isn’t going ahead/.test(lastMessage(yard, 'u_sophie')), lastMessage(yard, 'u_sophie'));
});

test('event: quietly added, quietly deleted, undone', async ({ go, tap, see, db, fill, page }) => {
  await go('/event/edit');
  await fill('What’s on?', 'Fencing');
  await page.getByRole('switch', { name: 'Tell everyone' }).click();
  await tap('Add to the diary');
  await see('In the diary', { exact: true });
  let yard = await db();
  const { id } = yard.events.find((e) => e.title === 'Fencing');
  const quiet = (y) => !y.updates.some((u) => u.title === 'Fencing') && !/Fencing/.test(lastMessage(y, 'u_james'));
  ok(quiet(yard), 'nobody told');
  await go('/event/' + id);
  await tap('More for this event');
  await tap('Delete this event');
  await page.getByRole('switch', { name: 'Tell everyone it’s off' }).click();
  await tap('Delete event');
  await see('Event deleted', { exact: true });
  await tap('Undo');
  yard = await db();
  ok(byId(yard.events, id), 'back');
  ok(quiet(yard), 'still nobody told');
});

test('event: put in an arena, it says where and keeps the arena', async ({ go, tap, see, db }) => {
  await go('/event/edit?id=e1');
  await tap(/^Arena: /);
  await tap('Indoor arena', { role: 'radio' });
  await tap('Save changes');
  const yard = await db();
  const { title, date } = byId(yard.events, 'e1');
  ok(
    new RegExp(`${title} is now .*, in the indoor arena\\.$`).test(lastMessage(yard, 'u_olivia')),
    lastMessage(yard, 'u_olivia'),
  );
  await go('/booking?date=' + date);
  await see(new RegExp(title));
});

test('rename a type of event', async ({ go, tap, fill, db }) => {
  await go('/event/edit');
  await tap('Change the list of types');
  await tap('Rename Clinic');
  await fill('Name', 'Training day');
  await tap('Save', { exact: true });
  await tap('Done', { exact: true });
  const yard = await db();
  const kinds = yard.yard.eventKinds;
  ok(kinds.includes('Training day') && !kinds.includes('Clinic'), `types: ${kinds}`);
  same(byId(yard.events, 'e2').kind, 'Training day', 'its events change with it');
});

test('add something on the day you’re looking at', async ({ api, go, tap, see, path }) => {
  await go('/yard/diary');
  await pick(api, 1);
  await tap('Add', { exact: true });
  await see('Farrier, vet or other visit');
  await tap(/^Yard event/);
  await see('Add an event');
  ok(path().endsWith(day(1)), path());
});

/* ---------- Arenas ---------- */

test('block several hours, free them, undo', async ({ api, go, tap, see, db, page, as }) => {
  const blocked = async () =>
    (await db()).bookings
      .filter((b) => b.date === day(NO_LESSONS) && b.arena === 'Indoor arena')
      .map((b) => b.hour)
      .sort((a, b) => a - b);
  await go('/booking?date=' + day(NO_LESSONS));
  await tap('Indoor arena', { role: 'radio' });
  const free = page.getByRole('button', { name: /Free\. Block this hour/ }).first();
  const hour = Number((await free.getAttribute('aria-label')).slice(0, 2));
  await free.click();
  await tap('2 hours', { role: 'radio' });
  await page.getByRole('dialog').getByRole('textbox').first().fill('Pony Club');
  await tap(/^Block \d\d:00 to/);
  await see(/Indoor arena blocked/);
  same(await blocked(), [hour, hour + 1], 'two hours');
  await as('u_olivia', '/owner/diary');
  await pick(api, NO_LESSONS);
  await see('Unavailable · Hired out · Pony Club');
  await as('u_yard', '/booking?date=' + day(NO_LESSONS));
  await tap('Indoor arena', { role: 'radio' });
  await tap(new RegExp(`^${String(hour).padStart(2, '0')}:00 to`));
  await see('Pony Club');
  await tap('Free it up again');
  await see(/free again/);
  same(await blocked(), [], 'freed');
  await tap('Undo');
  same(await blocked(), [hour, hour + 1], 'undone');
});

test('arena hours saved as “9 to 5” still give hours to book', async ({ prep, go, tap, see, page }) => {
  await prep((yard) => {
    Object.assign(yard.yard, { arenaOpenHour: 9, arenaCloseHour: 5 });
    yard.bookings = [];
  });
  await go('/booking?date=' + day(NO_LESSONS));
  await tap('Outdoor arena', { role: 'radio' });
  const free = page.getByRole('button', { name: /Free\. Block this hour/ });
  await see('Free');
  same(await free.count(), 8, 'hours from 9 to 5');
  await free.first().click();
  await tap('Block 09:00 to 10:00');
  await see(/Outdoor arena blocked/);
});

/* ---------- Notices ---------- */

test('notice: post, change, pin, take down, undo', async ({ go, tap, see, db, fill, page, as, gone }) => {
  const notice = async (id) => (await db()).updates.find((u) => (id ? u.id === id : /^Water off/.test(u.title)));
  await go('/notice');
  await fill('Headline', 'Water off on Friday');
  await fill('Details', 'From 9 until noon.');
  await page.getByRole('switch', { name: 'Pin to the top' }).click();
  await tap('Post it');
  await see('On the noticeboard');
  const { id, pinned } = await notice();
  same(pinned, true, 'pinned');
  await go('/noticeboard');
  await tap('More for “Water off on Friday”');
  await tap('Change it');
  await fill('Headline', 'Water off on Saturday');
  await tap('Save changes');
  same((await notice(id)).title, 'Water off on Saturday', 'changed');
  await go('/noticeboard');
  await tap('More for “Water off on Saturday”');
  await tap('Unpin it');
  same(!!(await notice(id)).pinned, false, 'unpinned');
  await tap('More for “Water off on Saturday”');
  await tap('Take it down');
  await see('Notice taken down');
  ok(!(await notice(id)), 'down');
  await tap('Undo');
  ok(await notice(id), 'back up');
  await as('u_olivia', '/noticeboard');
  await see('Water off on Saturday');
  await gone('Post');
});

test('staff can post and pin but not take down', { tag: '@staff' }, async ({ go, tap, see, gone, fill }) => {
  await go('/notice');
  await fill('Headline', 'Lost: one glove');
  await tap('Post it');
  await see('On the noticeboard');
  await go('/noticeboard');
  await tap('More for “Lost: one glove”');
  await see('Pin it to the top');
  await gone('Take it down');
});

/* ---------- Needs attention ---------- */

const overdue = (yard) => byId(yard.horses, 'h_pip').vaccinations.filter((v) => v.nextDue && v.nextDue < day(0)).length;

test('booster given today moves the next one on', async ({ go, tap, answer, see, db, gone }) => {
  await go('/attention');
  same(overdue(await db()), 1, 'overdue');
  await tap('Given today');
  await answer('Given today');
  await see('Recorded for Pip');
  const yard = await db();
  ok(
    byId(yard.horses, 'h_pip').vaccinations.some((v) => v.date === day(0)),
    'on the record',
  );
  same(overdue(yard), 0, 'overdue now');
  await gone('Was due');
});

test('booster not yet: hidden for now, still on the horse', async ({ go, tap, answer, see, db }) => {
  await go('/attention');
  await tap('Not yet');
  await see('This comes off the list for a week');
  await answer('Not yet');
  await see('Back on the list in a week');
  same(overdue(await db()), 1, 'still overdue on the record');
});
