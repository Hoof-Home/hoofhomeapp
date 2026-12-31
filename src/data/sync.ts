import { DB_VERSION } from './seed';
import type { AutoInvoice, DB, Yard, YardPlan } from './types';
import { arenaHours } from './util';

/**
 * Turns a yard (one `DB` object, as the screens use it) into the server's rows and back, and works out which rows
 * a change touched. Nothing here talks to the server: remoteStore.tsx does that.
 *
 * Each item in each list becomes one row in `records`, keyed by kind (the list's name) and id. The yard's settings
 * go in `yards.settings`, and its codes in `yard_codes`. Fields only the yard team may read are split off into
 * 'private_*' records (see supabase/migrations).
 */

/** The lists in a yard, in the order they're written (a horse before its visits, people before everything). */
export const KINDS = [
  'users',
  'stables',
  'paddocks',
  'services',
  'horses',
  'yardVisits',
  'visits',
  'bookings',
  'lessons',
  'events',
  'updates',
  'threads',
  'barnGroups',
  'careRequests',
  'serviceRequests',
  'invoices',
  'payments',
  'notifications',
] as const satisfies readonly (keyof DB)[];
export type Kind = (typeof KINDS)[number];

/** Fields only the yard owner and staff may read: kept in a separate record, so horse owners never receive them. */
export const PRIVATE_FIELDS: Partial<Record<Kind, string[]>> = {
  users: ['checks', 'notes', 'ownPrices'],
  careRequests: ['yardNote'],
  serviceRequests: ['yardNote'],
};

/** Yard fields the server keeps itself, apart from the settings. */
const CODE_FIELDS = ['id', 'signedUp', 'code', 'staffCode', 'referralCode', 'plan'] as const;

export type Row = { kind: string; id: string; data: Record<string, unknown>; pos?: number | null };
/** Where each item comes in its list, by `kind:id`. */
export type Positions = Map<string, number>;
export type YardRow = {
  id: string;
  created_at: string;
  settings: Record<string, unknown>;
  former?: Record<string, string> | null;
};
/** What only the yard owner is sent. `plan` came later, so it isn't there until its migration has been run. */
export type CodesRow = { code: string; staff_code: string; referral_code: string; plan?: YardPlan | null } | null;

type Item = Record<string, unknown>;

const keyOf = (kind: Kind, item: Item): string => String(kind === 'barnGroups' ? item.barn : item.id);
/** Notifications are shown newest first by time, so their order isn't kept. */
const ORDERED = (kind: Kind) => kind !== 'notifications';

/** Drops `undefined`s, as saving to JSON would, so before and after compare fairly. */
function clean<T>(x: T): T {
  return JSON.parse(JSON.stringify(x ?? null)) as T;
}

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]));
  }
  const ka = Object.keys(a).filter((k) => (a as Item)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Item)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same((a as Item)[k], (b as Item)[k]));
}

/** Splits an item into what everyone it's for may read, and the yard team's private part (if any). */
function split(kind: Kind, item: Item): { main: Item; priv?: Item } {
  const fields = PRIVATE_FIELDS[kind];
  if (!fields) return { main: item };
  const main: Item = { ...item };
  const priv: Item = {};
  for (const f of fields) {
    if (main[f] !== undefined) priv[f] = main[f];
    delete main[f];
  }
  return { main, priv: Object.keys(priv).length ? priv : undefined };
}

/** The yard's settings as the server keeps them: without its id, codes and so on. */
export function settingsOf(yard: Yard): Record<string, unknown> {
  const s = clean(yard) as unknown as Item;
  for (const f of CODE_FIELDS) delete s[f];
  return s;
}

/** Every row for a yard (used when a new yard is set up). */
export function toRows(db: DB): Row[] {
  const rows: Row[] = [];
  for (const kind of KINDS) {
    ((db[kind] ?? []) as unknown as Item[]).forEach((raw, i) => {
      const item = clean(raw);
      const id = keyOf(kind, item);
      const { main, priv } = split(kind, item);
      rows.push({ kind, id, data: main, pos: ORDERED(kind) ? i : null });
      if (priv) rows.push({ kind: `private_${kind}`, id, data: priv });
    });
  }
  return rows;
}

/** Puts a yard back together from the rows this person may read, with where each item comes in its list. */
export function fromRows(yard: YardRow, codes: CodesRow, rows: Row[]): { db: DB; positions: Positions } {
  const lists = Object.fromEntries(KINDS.map((k) => [k, [] as Item[]])) as Record<Kind, Item[]>;
  const positions: Positions = new Map();
  const posOf = new Map<Item, number>();
  const priv = new Map<string, Item>();
  for (const r of rows) if (r.kind.startsWith('private_')) priv.set(`${r.kind.slice(8)}:${r.id}`, r.data);
  for (const r of rows) {
    if (r.kind.startsWith('private_') || !(r.kind in lists)) continue;
    const kind = r.kind as Kind;
    // Private fields only ever come from the private record: in the main one, a horse owner could have put them there.
    const item: Item = { ...split(kind, r.data).main, ...priv.get(`${kind}:${r.id}`) };
    // The server stamps each row's id into its data; a barn group is keyed by its barn instead.
    if (kind === 'barnGroups') delete item.id;
    lists[kind].push(item);
    if (typeof r.pos === 'number') {
      positions.set(`${kind}:${r.id}`, r.pos);
      posOf.set(item, r.pos);
    }
  }
  for (const kind of KINDS) {
    if (ORDERED(kind)) {
      const at = (x: Item) => posOf.get(x) ?? Number.MAX_VALUE;
      lists[kind].sort((a, b) => at(a) - at(b) || String(a.id).localeCompare(String(b.id)));
    } else {
      lists[kind].sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));
    }
  }
  const settings = yard.settings as unknown as Yard;
  const db = {
    version: DB_VERSION,
    yard: {
      ...settings,
      ...arenaHours(settings),
      id: yard.id,
      signedUp: yard.created_at,
      code: codes?.code ?? '',
      staffCode: codes?.staff_code,
      referralCode: codes?.referral_code,
      plan: codes?.plan ?? undefined,
    },
    ...lists,
    former: yard.former && Object.keys(yard.former).length ? yard.former : undefined,
  } as unknown as DB;
  return { db, positions };
}

/** The longest run of positions that's already in order (patience sorting), as indexes into the list. */
function inOrder(pos: (number | undefined)[]): Set<number> {
  const tails: number[] = [];
  const prev: number[] = new Array(pos.length).fill(-1);
  pos.forEach((p, i) => {
    if (p === undefined) return;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pos[tails[mid]]! < p) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  });
  const run = new Set<number>();
  for (let i = tails.length ? tails[tails.length - 1] : -1; i !== -1; i = prev[i]) run.add(i);
  return run;
}

/**
 * New positions for whatever has been added to a list or moved in it: each goes between its neighbours, and everything
 * else stays where it was. So adding, removing or moving one item touches only that item.
 *
 * Things nobody moved are left alone even if two share a position (two people each added one at the same moment) or one
 * has none (the server adds people who join). Putting that right here would send the server something this person never
 * touched and may not be allowed to change, and it would turn down their own change along with it.
 */
function placeAll(kind: Kind, keys: string[], was: string[], positions: Positions): Map<string, number> {
  const pos = keys.map((id) => positions.get(`${kind}:${id}`));
  const [now, before] = [new Set(keys), new Set(was)];
  const order = was.filter((id) => now.has(id));
  const moving = keys.filter((id) => before.has(id)).some((id, i) => id !== order[i]);
  const kept = moving ? inOrder(pos) : new Set(keys.flatMap((id, i) => (before.has(id) ? [i] : [])));

  const moved = new Map<string, number>();
  let last = -Infinity;
  keys.forEach((id, i) => {
    if (kept.has(i)) {
      last = Math.max(last, pos[i] ?? last);
      return;
    }
    let next: number | undefined;
    for (let j = i + 1; j < keys.length; j++)
      if (kept.has(j) && pos[j] !== undefined) {
        next = pos[j];
        break;
      }
    const fresh = last === -Infinity ? (next === undefined ? 0 : next - 1) : next === undefined ? last + 1 : (last + next) / 2;
    moved.set(id, fresh);
    last = fresh;
  });
  return moved;
}

export type Changes = {
  /** Rows added or changed, in write order. */
  upserts: Row[];
  /** Rows removed, with people last (removing your own record is how you leave a yard). */
  deletes: { kind: string; id: string }[];
  /** The yard's new settings, if they changed. */
  settings?: Record<string, unknown>;
};

/** What changed between two versions of a yard. Upserted rows carry their position in their list. */
export function diff(before: DB, after: DB, positions: Positions): Changes {
  const upserts: Row[] = [];
  const deletes: { kind: string; id: string }[] = [];
  for (const kind of KINDS) {
    const was = new Map<string, Item>();
    for (const raw of (before[kind] ?? []) as unknown as Item[]) was.set(keyOf(kind, raw), raw);
    const now = new Set<string>();
    const items = (after[kind] ?? []) as unknown as Item[];
    const moved = ORDERED(kind)
      ? placeAll(
          kind,
          items.map((x) => keyOf(kind, x)),
          [...was.keys()],
          positions,
        )
      : new Map<string, number>();
    for (const raw of items) {
      const id = keyOf(kind, raw);
      now.add(id);
      const old = was.get(id);
      if (old && !moved.has(id) && same(old, raw)) continue;
      const next = split(kind, clean(raw));
      const prev = old ? split(kind, clean(old)) : undefined;
      const pos = moved.get(id) ?? positions.get(`${kind}:${id}`) ?? null;
      if (!prev || moved.has(id) || !same(prev.main, next.main)) upserts.push({ kind, id, data: next.main, pos });
      if (PRIVATE_FIELDS[kind] && !same(prev?.priv, next.priv) && (prev?.priv || next.priv))
        upserts.push({ kind: `private_${kind}`, id, data: next.priv ?? {} });
    }
    for (const id of was.keys()) if (!now.has(id)) deletes.push({ kind, id });
  }
  // People go last: once your own record goes, you're no longer in the yard.
  deletes.sort((a, b) => Number(a.kind === 'users') - Number(b.kind === 'users'));
  const s = settingsOf(after.yard);
  const changes: Changes = { upserts, deletes };
  if (!same(settingsOf(before.yard), s)) changes.settings = s;
  return changes;
}

export const isEmpty = (c: Changes) => !c.upserts.length && !c.deletes.length && !c.settings;

/* ---------- Changes that have to wait for signal ---------- */

/** One change someone made, kept until the server has it: each thing it touched, as it was and as it is now. */
export type Change = {
  /** Without a `was` it was added, and without a `now` it was taken away. */
  items: { kind: Kind; id: string; was?: Item; now?: Item }[];
  /** The new order of a list the yard arranges for itself, if something in it was added or moved. */
  order?: Partial<Record<Kind, string[]>>;
  settings?: { was: Item; now: Item };
};

/** The lists a yard puts in its own order. The rest are shown by date or name. */
const ARRANGED: Kind[] = ['stables', 'paddocks', 'services'];

const listOf = (db: DB, kind: Kind) => (db[kind] ?? []) as unknown as Item[];

/** Where each item comes in its list, for a yard that didn't come straight from the server. */
export function positionsOf(db: DB): Positions {
  const positions: Positions = new Map();
  for (const kind of KINDS) if (ORDERED(kind)) listOf(db, kind).forEach((x, i) => positions.set(`${kind}:${keyOf(kind, x)}`, i));
  return positions;
}

/** Whether a change is only the app keeping track of what's been read, not something the person did. */
export const isQuiet = (c: Change) =>
  !c.settings &&
  c.items.every(
    ({ kind, was, now }) =>
      !!was &&
      !!now &&
      (kind === 'notifications' || ((kind === 'threads' || kind === 'barnGroups') && same(was.messages, now.messages))),
  );

const isItem = (x: unknown): x is Item => !!x && typeof x === 'object' && !Array.isArray(x);
const haveIds = (x: unknown): x is Item[] => Array.isArray(x) && x.every((y) => isItem(y) && 'id' in y);

/**
 * Leaves out of a changed thing's lists whatever is the same before and after, so a message waiting for signal doesn't
 * carry the whole chat round with it, twice.
 */
function onlyWhatChanged(was: Item, now: Item): { was: Item; now: Item } {
  const out = { was: { ...was }, now: { ...now } };
  for (const [k, before] of Object.entries(was)) {
    const after = now[k];
    if (!haveIds(before) || !haveIds(after)) continue;
    const [a, b] = [before, after].map((list) => new Map(list.map((x) => [x.id, x])));
    out.was[k] = before.filter((x) => !same(x, b.get(x.id)));
    out.now[k] = after.filter((x) => !same(x, a.get(x.id)));
  }
  return out;
}

/** A change as something that can be kept and put on top of a newer copy of the yard. `rows` is what diff found. */
export function changeOf(before: DB, after: DB, rows: Changes): Change {
  const touched = new Map<string, { kind: Kind; id: string }>();
  for (const r of [...rows.upserts, ...rows.deletes]) {
    const kind = r.kind.replace(/^private_/, '') as Kind;
    touched.set(`${kind}:${r.id}`, { kind, id: r.id });
  }
  const find = (db: DB, kind: Kind, id: string) => listOf(db, kind).find((x) => keyOf(kind, x) === id);
  const change: Change = {
    items: [...touched.values()].map(({ kind, id }) => {
      const was = clean(find(before, kind, id)) ?? undefined;
      const now = clean(find(after, kind, id)) ?? undefined;
      return { kind, id, ...(was && now ? onlyWhatChanged(was, now) : { was, now }) };
    }),
  };
  for (const kind of ARRANGED)
    if (change.items.some((x) => x.kind === kind))
      change.order = { ...change.order, [kind]: listOf(after, kind).map((x) => keyOf(kind, x)) };
  if (rows.settings) change.settings = { was: settingsOf(before.yard), now: settingsOf(after.yard) };
  return change;
}

/**
 * Puts a change to one thing on top of whatever has happened to it since, touching only what the change touched: a new
 * message goes in beside the ones that arrived meanwhile. Where both changed the same detail, `wins` says whose stays.
 */
function merge(was: unknown, now: unknown, theirs: unknown, wins: 'now' | 'theirs' = 'now'): unknown {
  if (same(was, now)) return theirs;
  if (same(was, theirs)) return now;
  if (isItem(now) && isItem(theirs) && (was === undefined || isItem(was))) {
    const from: Item = was ?? {};
    const out: Item = { ...theirs };
    for (const k of new Set([...Object.keys(from), ...Object.keys(now)])) {
      const v = merge(from[k], now[k], theirs[k], wins);
      if (v === undefined) delete out[k];
      else out[k] = v;
    }
    return out;
  }
  if (haveIds(now) && haveIds(theirs) && (was === undefined || haveIds(was))) {
    const from = new Map((was ?? []).map((x) => [x.id, x]));
    const mine = new Map(now.map((x) => [x.id, x]));
    const out = theirs
      .filter((x) => mine.has(x.id) || !from.has(x.id))
      .map((x) => (mine.has(x.id) ? (merge(from.get(x.id), mine.get(x.id), x, wins) as Item) : x));
    for (const x of now) {
      if (from.has(x.id) || out.some((y) => y.id === x.id)) continue;
      // Messages stay in the order they were written.
      const later = typeof x.at === 'string' ? out.findIndex((y) => String(y.at ?? '') > String(x.at)) : -1;
      out.splice(later < 0 ? out.length : later, 0, x);
    }
    return out;
  }
  return wins === 'now' ? now : theirs;
}

/**
 * The same thing, even if two devices each made their own: an owner has one chat with the yard, whoever started it, and
 * a reminder is only sent once.
 */
const isSame = (kind: Kind, id: string, item: Item | undefined) => (x: Item) =>
  keyOf(kind, x) === id ||
  (kind === 'threads' && !!item && x.ownerId === item.ownerId) ||
  (kind === 'notifications' && !!item && x.key === item.key && x.userId === item.userId);

/**
 * Whether a change that has waited can't be made any more, because someone else got there first. `why` is what to tell
 * the person, if they need to know.
 */
export function beaten(change: Change, onto: DB): { why?: string } | undefined {
  for (const { kind, id, was, now } of change.items) {
    if (kind !== 'lessons' || was?.booking || !now?.booking) continue;
    const other = onto.lessons.find((l) => l.id === id)?.booking;
    if (other && other.ownerId !== (now.booking as Item).ownerId)
      return { why: 'Someone else booked that lesson just before you. Pick another time.' };
  }
  // The month's automatic invoices are made once, by whichever of the yard owner's devices says so first.
  const [was, now, theirs] = [change.settings?.was, change.settings?.now, onto.yard as unknown as Item].map(
    (s) => s?.autoInvoice as AutoInvoice | undefined,
  );
  if (now?.run && now.run !== was?.run && theirs?.run !== now.run && theirs?.lastRun === now.lastRun) return {};
  return undefined;
}

/**
 * Makes a change again on a newer copy of the yard. Everything it doesn't touch is shared with the copy it was given,
 * which stays as it was.
 */
export function replay(change: Change, onto: DB): DB {
  const db = { ...onto };
  const mine = (kind: Kind): Item[] => {
    if (db[kind] === onto[kind] || !db[kind]) (db as unknown as Record<Kind, Item[]>)[kind] = [...listOf(onto, kind)];
    return listOf(db, kind);
  };
  for (const { kind, id, was, now } of change.items) {
    const list = mine(kind);
    const at = list.findIndex(isSame(kind, id, now ?? was));
    const theirs = at < 0 ? undefined : list[at];
    if (!now) {
      if (theirs) list.splice(at, 1);
    } else if (!was) {
      // Added. If it's there already it had been saved, and we just didn't hear back.
      if (theirs) list[at] = merge(undefined, now, theirs, 'theirs') as Item;
      else list.push(now);
    } else if (theirs) {
      list[at] = merge(was, now, theirs) as Item;
    }
    // Otherwise someone has taken it away since, and there's nothing left to change.
  }
  for (const [kind, ids] of Object.entries(change.order ?? {}) as [Kind, string[]][]) {
    const rank = new Map(ids.map((id, i) => [id, i]));
    const place = (x: Item) => rank.get(keyOf(kind, x)) ?? ids.length;
    mine(kind).sort((a, b) => place(a) - place(b));
  }
  if (change.settings) {
    const codes = Object.fromEntries(CODE_FIELDS.map((f) => [f, db.yard[f]]));
    db.yard = { ...(merge(change.settings.was, change.settings.now, settingsOf(db.yard)) as Item), ...codes } as unknown as Yard;
  }
  return db;
}
