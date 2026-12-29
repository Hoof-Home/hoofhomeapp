import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Unsent } from './keeper';
import type { Membership } from './server';
import type { Account, DB } from './types';
import { addDays, today } from './util';
import { normalizeCode } from './yards';

/**
 * What the app showed last, kept on the device while someone is signed in, so it opens at once with or without signal
 * and then catches up. Changes the server hasn't got yet are kept beside it, so closing the app doesn't lose them.
 *
 * Both go when the person logs out. If a phone runs out of room, or its browser won't keep anything, the app works as
 * before: it asks the server each time.
 */

const COPY = 'hoofandhome:last-seen';
const UNSENT = 'hoofandhome:unsent';
const INVITES = 'hoofandhome:invites';
const SHAPE = 1; // goes up when what's kept changes shape, so an old copy isn't misread
const DAYS = 21; // older than this, it's no use to anyone
const PIECE = 500_000; // Android can only read back about 2 MB at a time, so a big yard is kept in pieces
const MOST = 2_000_000; // Safari keeps about 2.5 million letters for a site, and the sign-in needs room too

export type LastSeen = { account: Account; yards: Membership[]; db: DB; at: string };

/**
 * A yard without what nobody needs in the first second: other people's notifications, and finished things from months
 * ago. Money is never left out, so nothing adds up wrong, and nor is anything still to be billed.
 */
function lighter(db: DB, myId: string): DB {
  const recent = addDays(today(), -60);
  return {
    ...db,
    notifications: db.notifications
      .filter((n) => n.userId === myId)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 100),
    careRequests: db.careRequests.filter((r) => r.date >= recent || r.status === 'Sent' || r.status === 'Accepted'),
    lessons: db.lessons.filter((l) => l.date >= recent || (l.booking && !l.booking.invoiced)),
    bookings: db.bookings.filter((b) => b.date >= recent),
  };
}

async function read<T>(key: string): Promise<T | undefined> {
  const first = await AsyncStorage.getItem(key);
  if (!first) return undefined;
  const pieces = Number(/^(\d+) pieces$/.exec(first)?.[1] ?? 0);
  if (!pieces) return JSON.parse(first) as T;
  const rest = await AsyncStorage.multiGet(Array.from({ length: pieces }, (_, i) => `${key}:${i}`));
  return JSON.parse(rest.map(([, v]) => v ?? '').join('')) as T;
}

async function clear(key: string): Promise<void> {
  const all = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(all.filter((k) => k === key || k.startsWith(`${key}:`)));
}

async function write(key: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value);
  if (text.length > MOST) return clear(key);
  if (text.length <= PIECE) return AsyncStorage.setItem(key, text);
  const pieces = Array.from({ length: Math.ceil(text.length / PIECE) }, (_, i) => text.slice(i * PIECE, (i + 1) * PIECE));
  await clear(key);
  await AsyncStorage.multiSet([...pieces.map((p, i): [string, string] => [`${key}:${i}`, p]), [key, `${pieces.length} pieces`]]);
}

/** One at a time, in order: a copy still being written mustn't land after the log-out that clears it. */
let queue: Promise<unknown> = Promise.resolve();
const soon = <T>(job: () => Promise<T>): Promise<T | undefined> => {
  const done = queue.then(job).catch(() => undefined);
  queue = done;
  return done;
};

export const readLastSeen = () =>
  soon(async () => {
    const x = await read<LastSeen & { shape: number }>(COPY);
    return x?.shape === SHAPE && x.at.slice(0, 10) >= addDays(today(), -DAYS) ? x : undefined;
  });

export const keepLastSeen = (x: LastSeen) => soon(() => write(COPY, { ...x, db: lighter(x.db, x.account.id), shape: SHAPE }));

export const forgetLastSeen = () => soon(() => Promise.all([clear(COPY), clear(INVITES)]));

/**
 * The yard each invite led to, by its code. People go back to the text and tap the invite again to open the app, and only
 * the yard owner's device is told the codes: this is how anyone else's knows it's the yard they're already in.
 */
export const readInvites = async () => (await soon(() => read<Record<string, string>>(INVITES))) ?? {};

export const keepInvite = (code: string, yard: string) =>
  soon(async () => write(INVITES, { ...(await read<Record<string, string>>(INVITES)), [normalizeCode(code)]: yard }));

type Kept = Unsent & { by: string };

/** The ones this copy of the app is looking after. Another tab may have put its own there. */
const ours = new Set<string>();

/** Whether a change is this person's, and still worth sending: after so many days it's let go. */
const worthSending = (myId: string) => {
  const from = addDays(today(), -DAYS);
  return (u: Kept) => u.by === myId && u.at.slice(0, 10) >= from;
};

/** The changes this person made that the server hasn't got yet, oldest first. Whoever asks looks after them from now on. */
export const readUnsent = async (myId: string): Promise<Unsent[]> => {
  const all = (await soon(() => read<Kept[]>(UNSENT))) ?? [];
  const mine = all.filter(worthSending(myId));
  for (const u of mine) ours.add(u.id);
  return mine;
};

/** Keeps the changes still to be sent. Anything too old, or left by someone else who used this device, goes. */
export const keepUnsent = (myId: string, unsent: Unsent[]) =>
  soon(async () => {
    for (const u of unsent) ours.add(u.id);
    const others = ((await read<Kept[]>(UNSENT)) ?? []).filter(worthSending(myId)).filter((u) => !ours.has(u.id));
    const all = [...others, ...unsent.map((u) => ({ ...u, by: myId }))].sort((a, b) => a.at.localeCompare(b.at));
    await (all.length ? write(UNSENT, all) : clear(UNSENT));
  });

export const forgetUnsent = () => soon(() => clear(UNSENT));
