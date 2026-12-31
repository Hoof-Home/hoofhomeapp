// Lessons: the yard offering times and booking people in, and owners booking their own.
const { test, ok, same, sql, day, weekday, LESSONS, NO_LESSONS } = require('../support/helpers');

const on = (yard, date) => yard.lessons.filter((l) => l.date === date).sort((a, b) => a.time.localeCompare(b.time));
const free = (yard, date) => on(yard, date).find((l) => !l.booking);
const lesson = (yard, id) => yard.lessons.find((l) => l.id === id);
const told = (yard, who, title) => yard.notifications.filter((n) => n.userId === who && title.test(n.title)).length;
const lastMessage = (yard, who) => yard.threads.find((t) => t.ownerId === who).messages.at(-1).body;

test('yard adds times for one day, owners are told once', async ({ go, tap, see, db, page }) => {
  await go('/lessons?date=' + day(NO_LESSONS));
  const before = (await db()).notifications.length;
  await tap('Add lesson times');
  await see('Pick some times');
  await tap('Jumping', { role: 'tab' });
  for (const time of ['09:00', '10:00']) await page.getByRole('checkbox', { name: time, exact: true }).click();
  await tap('Offer 2 lessons');
  await see('2 lesson times added. Owners have been told');
  const yard = await db();
  same(
    on(yard, day(NO_LESSONS)).map((l) => [l.time, l.styles, l.minutes]),
    [
      ['09:00', ['Jumping'], 30],
      ['10:00', ['Jumping'], 30],
    ],
    'lessons',
  );
  same(
    ['u_olivia', 'u_james', 'u_sophie'].map((who) => told(yard, who, /lesson/i)),
    [1, 1, 1],
    'each told',
  );
  same(yard.notifications.length - before, 3, 'one notice each');
});

test('times every week, the whole day', async ({ go, tap, db, page }) => {
  await go('/lessons?date=' + day(NO_LESSONS));
  await tap('Add lesson times');
  await tap('All', { exact: true });
  await page.getByRole('switch', { name: `Every ${weekday(NO_LESSONS)}` }).click();
  await tap('One less: Weeks');
  const button = await page.getByRole('button', { name: /^Offer \d+ lessons/ }).innerText();
  await tap(/^Offer \d+ lessons/);
  const yard = await db();
  const [first, second, third, fourth] = [0, 7, 14, 21].map((n) => on(yard, day(NO_LESSONS + n)).length);
  ok(first > 3 && first === second && second === third, `same each week: ${first}, ${second}, ${third}`);
  same(fourth, 0, 'three weeks only');
  same(button.match(/\d+/)[0], String(first * 3), 'as many as the button said');
});

test('arena already booked is flagged first', async ({ go, tap, see, db, page, prep }) => {
  await prep((yard) => {
    yard.bookings.push({ id: 'bk_test', arena: yard.yard.lessonArena, date: day(NO_LESSONS), hour: 11, userId: 'u_james' });
  });
  await go('/lessons?date=' + day(NO_LESSONS));
  await tap('Add lesson times');
  await page.getByRole('checkbox', { name: /11:00 · arena taken/ }).click();
  await tap('Offer 1 lesson');
  await see('is taken at 11:00');
  await tap('Offer them');
  await see('1 lesson time added');
  same(
    on(await db(), day(NO_LESSONS)).map((l) => l.time),
    ['11:00'],
    'offered',
  );
});

test('repeat a day, clear the free times, undo', async ({ go, tap, see, db }) => {
  await go('/lessons?date=' + day(LESSONS));
  const n = on(await db(), day(LESSONS)).length;
  ok(n > 0, 'the sample has lessons that day');
  await tap(`Repeat every ${weekday(LESSONS)}`);
  await tap(/Add to 4/);
  await see(/Added to the next 4/);
  let yard = await db();
  same(
    [1, 2, 3, 4].map((week) => on(yard, day(LESSONS + 7 * week)).length),
    [n, n, n, n],
    'same each week',
  );
  await tap('Clear the free times');
  await see(/taken away/);
  yard = await db();
  ok(
    on(yard, day(LESSONS)).every((l) => l.booking),
    'only booked left',
  );
  await tap('Undo');
  same(on(await db(), day(LESSONS)).length, n, 'back after undo');
});

test('one time taken away and put back', async ({ go, tap, see, db }) => {
  await go('/lessons?date=' + day(LESSONS));
  const { id, time } = free(await db(), day(LESSONS));
  await tap(`More for ${time}`);
  await tap('Take this time away');
  await see(`${time} taken away`);
  ok(!lesson(await db(), id), 'gone');
  await tap('Undo');
  ok(lesson(await db(), id), 'back');
});

test('yard books somebody in, then cancels; owner told both times', async ({ go, tap, see, db, as, fill }) => {
  await go('/lessons?date=' + day(LESSONS));
  const { id, time, styles } = free(await db(), day(LESSONS));
  await tap(`More for ${time}`);
  await tap('Book someone in');
  await see('Choose who it’s for');
  await tap(/Who’s it for/);
  await tap(/Monty, James/, { role: 'radio' });
  if (styles?.length !== 1) await tap('Flat', { role: 'radio', exact: true });
  await fill('Anything to work on?', 'Long and low');
  await tap(/Book James in/);
  await see('Booked. James has been told');
  let yard = await db();
  const { ownerId, horseId, notes, invoiced } = lesson(yard, id).booking;
  same([ownerId, horseId, notes, invoiced], ['u_james', 'h_monty', 'Long and low', false], 'booking');
  same(told(yard, 'u_james', /booked in for a lesson/), 1, 'James told');
  ok(/booked in for a/.test(lastMessage(yard, 'u_james')), 'and in his chat');
  await tap(`More for ${time}`);
  await tap('Cancel this lesson');
  await see('They’ll be told');
  await tap('Cancel lesson', { exact: true });
  await see('Cancelled. James has been told');
  yard = await db();
  ok(!lesson(yard, id).booking, 'free again');
  same(told(yard, 'u_james', /cancelled/), 1, 'told');
  await as('u_james', '/notifications');
  await see('Your lesson has been cancelled');
  await see('You’re booked in for a lesson');
});

test('owner books and cancels her own', { tag: '@olivia' }, async ({ prep, go, tap, see, db, fill }) => {
  // The one she has in the sample may be over already, depending on the time of day.
  await prep((yard) => {
    yard.lessons = yard.lessons.filter((l) => l.booking?.ownerId !== 'u_olivia');
  });
  await go('/lessons?date=' + day(LESSONS));
  await tap('Book', { exact: true });
  await see('Choose flat or jumping');
  await tap('Flat', { role: 'radio', exact: true });
  await fill('Anything to work on?', 'Trot poles');
  await tap('Book it');
  await see(/Booked for/);
  const yard = await db();
  const booked = on(yard, day(LESSONS)).find((l) => l.booking?.ownerId === 'u_olivia');
  same(booked?.booking.notes, 'Trot poles', 'booked');
  ok(/I’ve booked a flat lesson/.test(lastMessage(yard, 'u_olivia')), 'yard messaged');
  await see('Your lesson', { exact: true });
  await tap('Cancel', { exact: true });
  await see('Cancel your lesson on');
  await tap('Cancel lesson', { exact: true });
  await see('Cancelled. The yard has been told');
  ok(!lesson(await db(), booked.id).booking, 'free again');
});

test('owner with nothing free is told so and can ask', { tag: '@olivia' }, async ({ go, see, prep, tap, path }) => {
  await prep((yard) => {
    yard.lessons = [];
  });
  await go('/lessons');
  await see('No free lessons just now');
  await tap('Message the yard');
  ok(/^\/thread\//.test(path()), path());
});

test('changing the length changes the price and the times', async ({ go, tap, see, db }) => {
  await go('/lessons?date=' + day(NO_LESSONS));
  await tap('Add lesson times');
  await see('£35.00 each');
  await tap('60 min', { role: 'tab' });
  await see('£70.00 each');
  same((await db()).yard.lessonMinutes, 60, 'kept');
});

test(
  'two people after the same time: the second is told, nothing is lost',
  { tag: ['@server', '@olivia', '@errors-expected', '@refusals-expected'] },
  async ({ go, tap, db, see, home }) => {
    await go('/lessons?date=' + day(LESSONS));
    const { id } = free(await db(), day(LESSONS));
    await tap('Book', { exact: true });
    // Sophie takes it first, and the news of that hasn't reached this phone.
    const booking = `{"ownerId":"${home.map.u_sophie}","horseId":"h_duchess","style":"Flat","bookedAt":"2026-01-01T00:00:00Z"}`;
    await sql(`
      begin;
      set local session_replication_role = replica;
      update public.records set data = jsonb_set(data, '{booking}', '${booking}')
        where yard_id = '${home.yard}' and kind = 'lessons' and id = '${id}';
      commit;`);
    await tap('Flat', { role: 'radio', exact: true });
    await tap('Book it');
    await see(/couldn’t be saved/);
    same(lesson(await db(), id).booking.ownerId, 'u_sophie', 'still Sophie’s');
  },
);
