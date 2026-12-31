// The phone apps talking to a server, as the real ones will: signing in, sending changes and photos, no signal, being told
// things, and putting themselves back together if something goes wrong.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { olivia, staff, yard } from '../support/pages';
import { db, fill, go, phone, prep, signIn, tap, text, until, wait, wrong } from '../support/phone';

/** Part of every page, made so that it can be told to fail. */
let broken = false;
jest.mock('@/components/TourBar', () => {
  const actual = jest.requireActual('@/components/TourBar');
  return {
    ...actual,
    TourBar: (props) => {
      require('@/data/store').useStore(); // so it's drawn again whenever anything changes
      if (globalThis.isBroken?.()) throw new Error('Broken on purpose');
      return require('react').createElement(actual.TourBar, props);
    },
  };
});
beforeEach(() => {
  broken = false;
  globalThis.isBroken = () => broken;
  Notifications.scheduleNotificationAsync.mockClear();
});

const lastMessage = (d) => d.threads.find((t) => t.ownerId === 'u_olivia').messages.at(-1).body;
const send = async (words) => {
  await fill('Write a message', words);
  await tap('Send');
};
const says = (words) => until(() => words.test(text()), words);

test('opens on the server’s yard, and a change gets there', async () => {
  await signIn('u_olivia');
  await go('/owner');
  await says(/Good (morning|afternoon|evening), Olivia/);
  expect(text()).toMatch(/Bramble/);
  await go('/thread/u_olivia');
  await send('From my phone');
  expect(lastMessage(await db())).toBe('From my phone');
});

test('a photo goes to the server', async () => {
  await signIn('u_olivia');
  await go('/horse/h_bramble');
  await tap(/photo/i);
  await wait(1500);
  expect((await db()).horses.find((h) => h.id === 'h_bramble').photo).toMatch(/^hh-file:y_.+\.jpg$/);
});

test('no signal: opens on what was there, keeps a change, and sends it later', async () => {
  await signIn('u_olivia');
  await go('/thread/u_olivia');
  await send('With signal');
  await wait(2500); // for it to put away a copy
  phone.signal = false;
  await go('/thread/u_olivia');
  await says(/With signal/);
  await send('Written in the barn');
  await says(/No signal/);
  expect(lastMessage(await db())).toBe('With signal');
  phone.signal = true;
  await go('/owner');
  await until(async () => lastMessage(await db()) === 'Written in the barn', 'the message to go');
});

test('the phone is told about something new, unless it’s quiet hours', async () => {
  const told = () =>
    Notifications.scheduleNotificationAsync.mock.calls.flatMap(([{ trigger, content }]) =>
      trigger === null ? [content.title] : [],
    );
  const tellJames = (title, quiet) =>
    prep((d) => {
      d.users.find((u) => u.id === 'u_james').quiet = quiet;
      d.notifications.push({
        id: `n_${title}`,
        userId: 'u_james',
        kind: 'message',
        key: `test:${title}`,
        title,
        body: 'x',
        at: new Date().toISOString(),
        read: false,
        delivered: false,
        href: '/noticeboard',
      });
    });
  const hour = (n) => `${String((new Date().getHours() + n + 24) % 24).padStart(2, '0')}:00`;

  await tellJames('Wake up');
  await signIn('u_james');
  await go('/owner');
  await wait(1500);
  expect(told()).toContain('Wake up');

  await tellJames('Sleep on', { from: hour(-1), to: hour(2) });
  await signIn('u_james');
  await go('/owner');
  await wait(1500);
  expect(told()).not.toContain('Sleep on');
  expect((await db()).notifications.find((n) => n.title === 'Sleep on').delivered).toBe(true);
});

test.each([
  ['u_yard', yard],
  ['u_staff', staff],
  ['u_olivia', olivia],
])('every page opens, as %s', async (who, urls) => {
  const faults = [];
  await signIn(who);
  for (const url of urls) {
    await go(url);
    for (let n = 0; n < 8 && text().length < 80; n++) await wait(800);
    const fault = wrong();
    if (fault) faults.push(`${url}: ${fault}`);
  }
  expect(faults).toEqual([]);
});

test('if the whole app falls over, Try again brings it back', async () => {
  const post = async (title) => {
    const date = new Date().toLocaleDateString('en-CA');
    await prep((d) => void d.updates.push({ id: `up_${title}`, title, body: 'x', date, pinned: true }));
  };
  await signIn('u_olivia');
  await go('/owner');
  await says(/, Olivia/);
  broken = true;
  await post('First');
  await says(/That didn’t open/);
  broken = false;
  wrong(); // React's complaints about it, which there should be
  await tap(/^Try again/);
  await says(/, Olivia/);
  await post('Second');
  await says(/Second/); // it still hears of changes
});

test('logging out clears the phone', async () => {
  await signIn('u_olivia');
  await go('/profile');
  await wait(1500);
  await tap('Log out');
  await says(/The whole yard, in one place/);
  const left = (await AsyncStorage.getAllKeys()).filter((k) => /last-seen|unsent|auth-token|invites/.test(k));
  expect(left).toEqual([]);
});
