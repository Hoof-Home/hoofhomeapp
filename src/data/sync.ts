import { DB_VERSION } from './seed';
import type { DB, Yard } from './types';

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
  users: ['checks', 'notes'],
  careRequests: ['yardNote'],
  serviceRequests: ['yardNote'],
};

/** Yard fields the server keeps itself, apart from the settings. */
const CODE_FIELDS = ['id', 'code', 'staffCode', 'referralCode'] as const;

export type Row = { kind: string; id: string; data: Record<string, unknown>; pos?: number | null };
/** Where each item comes in its list, by `kind:id`. */
export type Positions = Map<string, number>;
export type YardRow = { id: string; settings: Record<string, unknown>; former?: Record<string, string> | null };
export type CodesRow = { code: string; staff_code: string; referral_code: string } | null;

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

/** The yard's settings as the server keeps them: without its id and codes. */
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
    const item: Item = { ...r.data, ...priv.get(`${kind}:${r.id}`) };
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
      id: yard.id,
      code: codes?.code ?? '',
      staffCode: codes?.staff_code,
      referralCode: codes?.referral_code,
    },
    ...lists,
    former: yard.former && Object.keys(yard.former).length ? yard.former : undefined,
  } as unknown as DB;
  return { db, positions };
}

/**
 * New positions for the items in a list whose order changed. The longest run of items already in order keeps its
 * positions; every other item (added or moved) goes between its neighbours. So adding, removing or moving one item
 * touches only that item.
 */
function placeAll(kind: Kind, keys: string[], positions: Positions): Map<string, number> {
  const pos = keys.map((id) => positions.get(`${kind}:${id}`));
  // Longest strictly increasing run of known positions (patience sorting), as indexes into keys.
  const tails: number[] = [];
  const prev: number[] = new Array(keys.length).fill(-1);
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
  const keep = new Set<number>();
  for (let i = tails.length ? tails[tails.length - 1] : -1; i !== -1; i = prev[i]) keep.add(i);

  const moved = new Map<string, number>();
  let last = -Infinity;
  keys.forEach((id, i) => {
    if (keep.has(i)) {
      last = pos[i]!;
      return;
    }
    let next: number | undefined;
    for (let j = i + 1; j < keys.length; j++)
      if (keep.has(j)) {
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
          positions,
        )
      : new Map<string, number>();
    for (const raw of items) {
      const id = keyOf(kind, raw);
      now.add(id);
      const old = was.get(id);
      if (old === raw && !moved.has(id)) continue;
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
