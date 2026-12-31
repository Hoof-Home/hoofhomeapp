// What the tests of the phone apps are written with. There's no phone: the app is drawn as an iPhone and then an Android
// phone would, but into memory, and things on it are pressed by name. README.md goes through the words.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, cleanup, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, Share } from 'react-native';

import { seedWorld } from '@/data/yards';
import { supabase } from '@/lib/supabase';
import { SERVER } from './places';
import { WRONG } from './pages';

const YARD = 'hoofandhome:yard:y_willowbrook'; // where a phone keeps the sample yard
const onServer = !!process.env.EXPO_PUBLIC_SUPABASE_URL;
const { setTimeout: realTimeout } = jest.requireActual('timers');

jest.setTimeout(120_000);

/** What's happened outside the app: what it asked the phone to share, and what the phone asked in a box of its own. */
export const phone = { signal: true, shared: undefined, asked: undefined };

/* ---------- Waiting ---------- */

/** What the app has asked the server for, and is still waiting to hear. */
const asking = new Set();
const ask = (...request) => {
  if (!phone.signal) return Promise.reject(new TypeError('Network request failed'));
  const answer = globalThis.realFetch(...request);
  asking.add(answer);
  const heard = () => asking.delete(answer);
  answer.then(heard, heard);
  return answer;
};
/**
 * Moves the app's clock on, which the router's test kit stops. When there's a server, the clock is held until it's
 * answered, so that a slow computer makes no difference.
 */
export const wait = (ms = 600) =>
  act(async () => {
    if (!onServer) return void (await jest.advanceTimersByTimeAsync(ms));
    for (let gone = 0; gone < ms; gone += 50) {
      await new Promise((go) => realTimeout(go, 5)); // to hear of other people's changes
      while (asking.size) await Promise.allSettled(asking);
      await jest.advanceTimersByTimeAsync(50);
    }
  });
/** Keeps waiting until something is so. */
export const until = async (check, what) => {
  for (let n = 0; n < 100; n++) {
    if (await check()) return;
    await wait(300);
  }
  throw new Error(`Waited too long for ${what}. It says: ${text().slice(0, 600)}`);
};

/* ---------- The server ---------- */

/** Asks the stand-in server for something only the tests may have (forTests, in server.js). */
export async function call(what, body) {
  const r = await globalThis.realFetch(`http://127.0.0.1:${SERVER}/test/${what}`, {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const answer = await r.json();
  if (!r.ok) throw new Error(`${what}: ${answer.message}`);
  return answer;
}
/** On the server, each test has a yard of its own: `home` is its id, and what everyone's called in it. */
let home;
const real = (words) =>
  Object.entries(home?.map ?? {}).reduce((t, [short, long]) => t.replace(new RegExp(`\\b${short}\\b`, 'g'), long), words);

/* ---------- Using the app ---------- */

let drawn = false;

/** Signs someone in on this phone, which has nothing on it. */
export const signIn = async (who) => {
  await AsyncStorage.clear();
  if (who === 'nobody') return;
  if (!home) return AsyncStorage.setItem('hoofandhome:me', JSON.stringify({ userId: who, yardId: 'y_willowbrook' }));
  await AsyncStorage.setItem('sb-127-auth-token', JSON.stringify(await call(`session?user=${home.map[who]}`)));
  await AsyncStorage.setItem('hoofandhome:server-yard', home.yard);
};
/** Opens the app at a page. */
export const go = async (url) => {
  await cleanup();
  await renderRouter('./src/app', { initialUrl: real(url) });
  drawn = true;
  await wait(onServer ? 900 : 400);
};
/** All the words on the page. Words in one line run on from each other, however many ways they're drawn. */
export const text = () => {
  const words = (n, gap = ' ') => {
    if (Array.isArray(n)) return n.map((part) => words(part, gap)).join(gap);
    return typeof n === 'string' ? n : n ? words(n.children, n.type === 'Text' ? '' : gap) : '';
  };
  return words(screen.toJSON()).replace(/\s+/g, ' ');
};

const ROLES = ['button', 'link', 'menuitem', 'tab', 'radio', 'switch', 'checkbox'];
const called = (control) => control.props.accessibilityLabel ?? control.props['aria-label'] ?? '';
/** Every control with this name, whatever sort it is. Icons are letters in a font of their own, so a name can start with one. */
export const controls = (name) => {
  const icons = '[\\ue000-\\uf8ff\\s]*';
  const pattern =
    name instanceof RegExp
      ? new RegExp(name.source.replace(/^\^/, `^${icons}`), name.flags)
      : new RegExp(`^${icons}${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${icons}$`);
  return ROLES.flatMap((role) => screen.queryAllByRole(role, { name: pattern }));
};
/** Presses something: by its name, or having found it. If there are pop-ups, `nth: -1` is the one on top. */
export const tap = async (which, { nth = 0 } = {}) => {
  const control = typeof which === 'string' || which instanceof RegExp ? controls(which).at(nth) : which;
  if (!control) {
    const there = ROLES.flatMap((role) => screen.queryAllByRole(role)).map(called);
    throw new Error(`There’s nothing called ${which}. There’s: ${there.filter(Boolean).join(', ').slice(0, 600)}`);
  }
  await act(async () => {
    fireEvent.press(control);
  });
  await wait();
};
/** Types into the box with this label. */
export const fill = async (label, words) => {
  await act(async () => {
    fireEvent.changeText(screen.getAllByLabelText(label).at(-1), words);
  });
  await wait(100);
};
/** Says yes to what the phone has asked in its own box, which it's done with `phone.asked`. */
export const sayYes = async () => {
  const { onPress } = phone.asked.buttons.find((b) => b.style !== 'cancel');
  await act(async () => onPress());
  await wait();
};
/** The yard as it's saved, once what was just done has been. */
export const db = async () => {
  await wait(900);
  return home ? call(`db?yard=${home.yard}`) : JSON.parse(await AsyncStorage.getItem(YARD));
};
/** Changes the yard on the server, as somebody else would. */
export const prep = async (change) => {
  const yard = await call(`db?yard=${home.yard}`);
  change(yard);
  await call(`put?yard=${home.yard}`, yard);
};

/* ---------- Before and after each test ---------- */

const complaints = [];
/** Things React says that aren't about the app: tests moving faster than it likes, and the router's own screens. */
const NOT_OURS = /not wrapped in act|same name nested/;
/** What's wrong with the page, if anything: an error, a part that's missing, or hardly anything there. */
export const wrong = () => {
  const said = text();
  const ours = complaints.splice(0).filter((c) => !NOT_OURS.test(c));
  if (ours.length) return ours[0].slice(0, 900);
  if (WRONG.test(said)) return `It says “${WRONG.exec(said)[0]}”`;
  if (said.length < 80) return `There’s hardly anything on it: “${said}”`;
};

beforeEach(async () => {
  Object.assign(phone, { signal: true, shared: undefined, asked: undefined });
  complaints.length = 0;
  drawn = false;
  jest.spyOn(console, 'error').mockImplementation((...words) => complaints.push(words.map(String).join(' ')));
  jest.spyOn(Share, 'share').mockImplementation(async (what) => {
    phone.shared = what;
    return { action: 'sharedAction' };
  });
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
    phone.asked = { title, message, buttons };
  });
  if (onServer) {
    globalThis.fetch = ask;
    home = await call('seed', seedWorld().yards[0]);
  }
});
afterEach(async () => {
  const problem = drawn && wrong();
  await cleanup();
  jest.restoreAllMocks();
  if (problem) throw new Error(problem);
});
// The app would hang up a moment after the last page has gone, but its clock has stopped by then.
afterAll(() => void supabase?.realtime.disconnect());
