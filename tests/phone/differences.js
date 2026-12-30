// What works differently on a phone from in a browser: pop-ups over pop-ups, the phone's own share sheet and questions,
// its camera and photos, and what's left out.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { screen } from '@testing-library/react-native';

import { controls, db, fill, go, phone, signIn, tap, text } from '../support/phone';

const bramble = (yard) => yard.horses.find((h) => h.id === 'h_bramble');

test('a horse’s menu opens a pop-up, and that opens another', async () => {
  await signIn('u_yard');
  await go('/horse/h_bramble');
  await tap(/^Move stable/);
  expect(text()).toMatch(/Move Bramble/);
  await tap(/^Stable:/);
  const stables = screen.getAllByRole('radio');
  expect(stables.length).toBeGreaterThan(1);
  await tap(stables.at(-1));
  await tap(/^(Move|Swap with .*)$/);
  expect(bramble(await db()).stableId).not.toBe('s1');
});

test('vet care', async () => {
  await signIn('u_yard');
  await go('/horse/h_bramble');
  await tap(/^Mark as under vet care/);
  await fill('What the yard needs to know', 'Lame, near fore');
  await tap('Save');
  expect(bramble(await db())).toMatchObject({ underVetCare: true });
});

test('a photo of a horse', async () => {
  await signIn('u_olivia');
  await go('/horse/h_bramble');
  await tap(/photo/i);
  if (controls(/library/i).length) await tap(/library/i);
  expect(bramble(await db()).photo).toMatch(/^file:/);
});

test('download your data goes to the share sheet', async () => {
  await signIn('u_olivia');
  await go('/profile');
  await tap(/^Download your data/);
  expect(phone.shared.message).toMatch(/Bramble/);
  expect(phone.shared.message).not.toMatch(/Monty/);
});

test('an invoice has no printing or copying, which only a browser can do', async () => {
  await signIn('u_olivia');
  await go('/invoice/i2');
  expect(text()).toMatch(/40-12-34/);
  expect(controls(/Print|^Copy/)).toHaveLength(0);
});

test('nothing about what Hoof & Home costs, or paying it, as the App Store and Google Play don’t allow it', async () => {
  const price = /£(10|25|45)\b|a month|Hoof & Home payment/;
  await signIn('nobody');
  await go('/');
  expect(text()).toMatch(/Ready to start\?/);
  expect(text()).not.toMatch(price);
  await go('/signup');
  await tap(/^I run a yard/);
  expect(text()).not.toMatch(price);

  await signIn('u_yard');
  await go('/yard');
  const yard = await db();
  yard.yard.plan = { on: true, state: 'late', since: '2027-01-05', next: '2027-02-05', price: 25 };
  // The server says when the price changes, whichever way they use the app.
  const title = 'Your price goes up to £25 a month';
  const told = { userId: 'u_yard', kind: 'payment', key: 'price-change:2027-02-05:2500', title, body: 'From 5 February.' };
  yard.notifications.push({ ...told, id: 'n_price', at: new Date().toISOString(), read: false, delivered: false });
  await AsyncStorage.setItem('hoofandhome:yard:y_willowbrook', JSON.stringify(yard));
  for (const page of ['/yard', '/attention', '/notifications']) {
    await go(page);
    expect(text()).not.toMatch(price);
  }
  if (controls(/^Mark all as read/).length) await tap(/^Mark all as read/);
  expect((await db()).notifications.find((n) => n.id === 'n_price')).toMatchObject({ read: false, delivered: false });
  await go('/help');
  expect(text()).not.toMatch(/£(10|25|45)\b/);
  await go('/yard-settings?tab=Subscription');
  expect(text()).toMatch(/Your plan.*Payment failed.*You can’t change this in the app/);
  expect(text()).not.toMatch(/£(10|25|45)\b/);
  expect(controls(/payment|Put it right/i)).toHaveLength(0);

  // Nor for a yard that never pays.
  yard.yard.plan = { on: true };
  yard.yard.subscription = { freeUntil: '9999-12-31' };
  await AsyncStorage.setItem('hoofandhome:yard:y_willowbrook', JSON.stringify(yard));
  await go('/notifications');
  expect(text()).not.toMatch(price);
  await go('/yard-settings?tab=Subscription');
  expect(text()).toMatch(/Your plan.*Free for good.*There’s nothing to pay\./);
  expect(text()).not.toMatch(/£10\b/);
});

test('the phone itself asks before anyone is taken off the yard', async () => {
  const james = async () => (await db()).users.some((u) => u.id === 'u_james');
  await signIn('u_yard');
  await go('/yard-settings?tab=Users');
  await tap(/^More for James Carter/);
  await tap(/^Remove from the yard/);
  await tap(/^Give 7 days/);
  expect((await db()).users.find((u) => u.id === 'u_james').notice).toBeTruthy();
  expect(await james()).toBe(true);
});

test('a message', async () => {
  await signIn('u_olivia');
  await go('/thread/u_olivia');
  await fill('Write a message', 'Hello from the phone');
  await tap('Send');
  expect((await db()).threads.find((t) => t.ownerId === 'u_olivia').messages.at(-1).body).toBe('Hello from the phone');
  expect(text()).toMatch(/Hello from the phone/);
});

test('accept a request, then undo', async () => {
  const statuses = async () => {
    const { careRequests, serviceRequests } = await db();
    return [...careRequests, ...serviceRequests].map((r) => r.status);
  };
  await signIn('u_yard');
  await go('/requests');
  const before = await statuses();
  await tap('Accept');
  expect(await statuses()).not.toEqual(before);
  await tap(/^Undo: Accepted/);
  expect(await statuses()).toEqual(before);
});

test('picking a day from the month', async () => {
  await signIn('u_yard');
  await go('/event/edit');
  await fill('What’s on?', 'Fun day');
  await tap(/^Date: .* Choose from a month/);
  await tap(/^\w+ \d+ \w+ \d{4}/, { nth: -1 });
  await tap(/^Add to the diary/);
  expect((await db()).events.map((e) => e.title)).toContain('Fun day');
});

test('arranging sections', async () => {
  await signIn('u_yard');
  await go('/yard');
  await tap('Arrange sections');
  await tap(/^Move .* down$/);
  await tap('Done');
  expect((await db()).users.find((u) => u.id === 'u_yard').layout).toBeTruthy();
});

test('the settings menu, and the pop-ups under it', async () => {
  const barns = async () => (await db()).yard.barns;
  await signIn('u_yard');
  await go('/yard-settings');
  await tap(/^Settings menu/);
  await tap(/^Barns/, { nth: -1 });
  await tap('Add barn');
  await fill('Barn name', 'New Barn');
  await tap('Add barn', { nth: -1 });
  expect(await barns()).toContain('New Barn');
  await tap('More for New Barn');
  await tap('Rename');
  await fill('Barn name', 'Old Barn');
  await tap('Save');
  expect(await barns()).toContain('Old Barn');
});

test('leaving the sample yard', async () => {
  await signIn('u_olivia');
  await go('/profile');
  await tap('Leave the sample yard');
  expect(text()).toMatch(/The whole yard, in one place/);
});
