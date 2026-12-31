import type { DB, Horse, Invoice, Role, Service } from './types';

/** A horse's turnout routine in a line, e.g. "Winter: Day · Summer: Day & night". */
export function turnoutLabel(h: Horse): string {
  const parts = [h.turnoutWinter && `Winter: ${h.turnoutWinter}`, h.turnoutSummer && `Summer: ${h.turnoutSummer}`];
  return parts.filter(Boolean).join(' · ') || h.turnout;
}

/** The number at the end of a stable's name ("Top 12" → 12), if it has one. */
export function stableNumber(name: string): number | undefined {
  const m = name.match(/(\d+)\s*$/);
  return m ? Number(m[1]) : undefined;
}

/** The short name a barn's stables are numbered with: "Top Barn" → "Top", "The Mews" → "Mews", unless another barn starts the same way. */
export function stablePrefix(db: DB, barn: string): string {
  const first = keyWord(barn);
  const clash = barnsOf(db).some((b) => b !== barn && keyWord(b) === first);
  return clash ? barn.replace(LEADING_ARTICLE, '') : first;
}

const LEADING_ARTICLE = /^(the|a|an)\s+(?=\S)/i;

/** The first word of a barn's name that says which barn it is: "The Mews" → "Mews". */
function keyWord(barn: string): string {
  return barn.trim().replace(LEADING_ARTICLE, '').split(/\s+/)[0];
}

/** Stables numbered with "The", "A" or "An" in front ("The 1" or "The Mews 1" in The Mews) lose it: "Mews 1". */
export function fixArticlePrefixes(d: DB): void {
  for (const s of d.stables) {
    const m = s.name.match(/^(the|a|an)\s+(.*?)\s*(\d+)$/i);
    if (
      !m ||
      !s.block
        .trim()
        .toLowerCase()
        .startsWith(m[1].toLowerCase() + ' ')
    )
      continue;
    s.name = `${m[2] || stablePrefix(d, s.block)} ${m[3]}`;
  }
}

/** A barn's highest-numbered stables: the ones that go when it has fewer. */
const lastStables = (d: DB, barn: string, n: number) =>
  d.stables
    .filter((s) => s.block === barn)
    .sort((a, b) => (stableNumber(b.name) ?? 0) - (stableNumber(a.name) ?? 0))
    .slice(0, n);

/** The stables with a horse in them that stop a barn going down to `count`. */
export function stablesInTheWay(d: DB, barn: string, count: number): string[] {
  const extra = d.stables.filter((s) => s.block === barn).length - count;
  if (extra <= 0) return [];
  return lastStables(d, barn, extra)
    .filter((s) => d.horses.some((h) => h.stableId === s.id))
    .map((s) => s.name);
}

/**
 * Give a barn exactly `count` stables, numbered 1 to count. Adds missing numbers, and removes the highest-numbered
 * stables when lowering it, unless there's a horse in one of them: then nothing changes (see stablesInTheWay).
 */
export function setStableCount(d: DB, barn: string, count: number): void {
  const prefix = stablePrefix(d, barn);
  const inBarn = d.stables.filter((s) => s.block === barn);
  if (count < inBarn.length) {
    if (stablesInTheWay(d, barn, count).length) return;
    const ids = new Set(lastStables(d, barn, inBarn.length - count).map((s) => s.id));
    d.stables = d.stables.filter((s) => !ids.has(s.id));
  } else {
    const used = new Set(inBarn.map((s) => stableNumber(s.name)));
    let n = 1;
    for (let added = inBarn.length; added < count; n++) {
      if (used.has(n)) continue;
      d.stables.push({ id: uid('s'), name: `${prefix} ${n}`, block: barn });
      added++;
    }
  }
  // Keep stables in barn order, then by number, so every list and drop-down reads 1, 2, 3…
  const order = barnsOf(d);
  d.stables.sort(
    (a, b) =>
      order.indexOf(a.block) - order.indexOf(b.block) ||
      (stableNumber(a.name) ?? 9999) - (stableNumber(b.name) ?? 9999) ||
      a.name.localeCompare(b.name),
  );
}

/** Renames a barn everywhere it's mentioned: its numbered stables ("Main 3" becomes "Top 3"), its horses and its chat. */
export function renameBarn(d: DB, from: string, to: string): void {
  const name = to.trim();
  if (!name || name === from || barnsOf(d).includes(name)) return;
  const was = stablePrefix(d, from);
  d.yard.barns = barnsOf(d).map((b) => (b === from ? name : b));
  const inBarn = d.stables.filter((s) => s.block === from);
  for (const s of inBarn) s.block = name;
  for (const h of d.horses) if (h.barn === from) h.barn = name;
  const now = stablePrefix(d, name);
  for (const s of inBarn) if (s.name === `${was} ${stableNumber(s.name)}`) s.name = `${now} ${stableNumber(s.name)}`;
  const chat = d.barnGroups?.find((g) => g.barn === from);
  const old = d.barnGroups?.find((g) => g.barn === name); // left behind by a barn that once had this name
  if (chat && old) {
    chat.messages = [...old.messages, ...chat.messages].sort((a, b) => a.at.localeCompare(b.at));
    d.barnGroups = d.barnGroups!.filter((g) => g !== old);
  }
  if (chat) chat.barn = name;
}

/**
 * When the arenas open and close, put right if they can't be: closing has to come after opening, or there'd be no hours to
 * book. Yard settings once let any numbers be typed in, so some yards have "9 to 5" or "8 to 8" saved, meaning the evening.
 */
export function arenaHours(yard: { arenaOpenHour?: unknown; arenaCloseHour?: unknown }): {
  arenaOpenHour: number;
  arenaCloseHour: number;
} {
  const hour = (x: unknown, from: number, to: number) =>
    typeof x === 'number' && Number.isInteger(x) && x >= from && x <= to ? x : undefined;
  const open = hour(yard.arenaOpenHour, 0, 23) ?? 7;
  const close = hour(yard.arenaCloseHour, 1, 24) ?? 20;
  if (close > open) return { arenaOpenHour: open, arenaCloseHour: close };
  if (close <= 12 && close + 12 > open) return { arenaOpenHour: open, arenaCloseHour: close + 12 };
  return { arenaOpenHour: 7, arenaCloseHour: 20 };
}

/** Renames an arena, along with the bookings in it. */
export function renameArena(d: DB, from: string, to: string): void {
  d.yard.arenas = d.yard.arenas.map((a) => (a === from ? to : a));
  if (d.yard.lessonArena === from) d.yard.lessonArena = to;
  for (const b of d.bookings) if (b.arena === from) b.arena = to;
}

/** An emergency contact in a line: "Tom Bennett (Husband) · 07700 900202". */
export function emergencyLabel(e?: { name: string; phone: string; relation?: string }, legacy?: string): string {
  if (!e?.name && !e?.phone) return legacy ?? '';
  return [`${e.name}${e.relation ? ` (${e.relation})` : ''}`, e.phone].filter(Boolean).join(' · ');
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * An id that comes out the same whichever device works it out, for things two devices might each make at the same
 * moment: a reminder, or a chat that both sides start. Then there's one of it, not two.
 */
export function fixedId(prefix: string, key: string): string {
  return `${prefix}_${key.replace(/[^A-Za-z0-9-]+/g, '_')}`;
}

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  return toISODate(new Date());
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Thursday 31 December": the date at the top of the home pages. */
export function dayInFull(iso: string): string {
  const d = parseDate(iso);
  return `${DAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

export function formatDate(iso: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!iso) return '';
  const d = parseDate(iso);
  const parts = [] as string[];
  if (opts.weekday !== false) parts.push(DAYS[d.getDay()]);
  parts.push(`${d.getDate()} ${MONTHS[d.getMonth()]}`);
  if (opts.year) parts.push(`${d.getFullYear()}`);
  return parts.join(' ');
}

export function relativeDay(iso: string): string {
  const diff = Math.round((parseDate(iso).getTime() - parseDate(today()).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return formatDate(iso);
}

export function formatTime(isoTs: string): string {
  const d = new Date(isoTs);
  const date = toISODate(d);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return date === today() ? time : `${formatDate(date, { weekday: false })}, ${time}`;
}

/** When a message came, kept short for a list of chats: "07:30", "Yesterday", "Tue", "12 Dec". */
export function shortWhen(isoTs: string): string {
  const date = toISODate(new Date(isoTs));
  const t = today();
  if (date >= t) return formatTime(isoTs);
  if (date === addDays(t, -1)) return 'Yesterday';
  return date > addDays(t, -7) ? formatDate(date).split(' ')[0] : formatDate(date, { weekday: false });
}

/** "Keep in · Morning haynet · Evening haynet · Fly mask off" */
export function careLabel(r: {
  fullLivery?: boolean;
  keepIn: boolean;
  farrier?: boolean;
  haynetAM: boolean;
  haynetPM: boolean;
  other?: string;
}): string {
  return [
    r.fullLivery && 'Full livery',
    r.keepIn && 'Keep in',
    r.farrier && 'Farrier',
    r.haynetAM && 'Morning haynet',
    r.haynetPM && 'Evening haynet',
    r.other,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Yard owner or yard staff: anyone who works at the yard. */
export function isYardSide(role: Role): boolean {
  return role === 'yard' || role === 'staff';
}

/** Where each role lands after signing in. */
export function homeFor(role: Role): '/yard' | '/owner' {
  return isYardSide(role) ? '/yard' : '/owner';
}

/** The yard's barns, in order, plus any stable block not yet listed. */
export function barnsOf(db: DB): string[] {
  const listed = db.yard.barns ?? [];
  return [...listed, ...new Set(db.stables.map((s) => s.block).filter((b) => !listed.includes(b)))];
}

/** Yard paperwork for each horse, ticked by the yard owner (with the date) on the horse's page. */
export const PAPERWORK = [
  ['induction', 'Yard induction done'],
  ['contract', 'Livery contract signed'],
] as const;

/** A horse's barn: the one it's set to, or else the barn its stable is in. */
export function horseBarn(db: DB, h: Horse): string | undefined {
  return h.barn ?? db.stables.find((s) => s.id === h.stableId)?.block;
}

/** Where a horse lives, e.g. "Top Barn · Top 1", for the yard and staff. */
export function horseWhere(db: DB, horseId: string): string | undefined {
  const h = db.horses.find((x) => x.id === horseId);
  if (!h) return undefined;
  return [horseBarn(db, h), db.stables.find((s) => s.id === h.stableId)?.name].filter(Boolean).join(' · ') || undefined;
}

/** Feed and bedding are asked for by the bag or bale, so owners say how many. */
export function takesQuantity(s?: Service): boolean {
  return !!s && /feed|bedding|forage|hay|shavings|straw|pellet/i.test(`${s.category ?? ''} ${s.name}`);
}

/** "3 × Bag of shavings" for more than one, else just the name. */
export function withQty(name: string, qty?: number): string {
  return qty && qty > 1 ? `${qty} × ${name}` : name;
}

/** Price list items grouped by category, in a steady order. */
export function priceGroups(items: Service[]): [string, Service[]][] {
  const groups = new Map<string, Service[]>();
  for (const s of items) {
    const c = s.category || 'Extras';
    groups.set(c, [...(groups.get(c) ?? []), s]);
  }
  return [...groups.entries()];
}

export function hourLabel(h: number): string {
  return `${pad(h)}:00`;
}

/** "09:30" → "09:30–10:00": every lesson is 30 minutes. */
export function lessonLabel(time: string, minutes = 30): string {
  const [h, m] = time.split(':').map(Number);
  const end = h * 60 + m + minutes;
  return `${time}–${pad(Math.floor(end / 60))}:${pad(end % 60)}`;
}

/** Every half-hour start time between two hours, e.g. 07:00 … 20:30. */
export function halfHours(fromHour: number, toHour: number): string[] {
  const out: string[] = [];
  for (let h = fromHour; h < toHour; h++) out.push(`${pad(h)}:00`, `${pad(h)}:30`);
  return out;
}

/** "1 invoice", "3 invoices". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "£1,192.00". */
export function money(n: number): string {
  const [pounds, pence] = Math.abs(n).toFixed(2).split('.');
  const sign = n <= -0.005 ? '−' : '';
  return `${sign}£${pounds.replace(/\B(?=(\d{3})+$)/g, ',')}.${pence}`;
}

export function ageFrom(yearOfBirth: number): number {
  return new Date().getFullYear() - yearOfBirth;
}

export function invoiceTotal(inv: Invoice): number {
  return inv.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
}

export function invoicePaid(db: DB, inv: Invoice): number {
  return db.payments.filter((p) => p.invoiceId === inv.id).reduce((s, p) => s + p.amount, 0);
}

export function invoiceOutstanding(db: DB, inv: Invoice): number {
  return Math.max(0, invoiceTotal(inv) - invoicePaid(db, inv));
}

export type LedgerRow = {
  id: string;
  date: string;
  label: string;
  amount: number; // + charge, − payment
  balance: number;
  kind: 'invoice' | 'payment';
  refId: string;
};

/** Running tally for one horse owner: invoices sent add to the balance, payments take it down. */
export function ledger(db: DB, ownerId: string): LedgerRow[] {
  const rows: Omit<LedgerRow, 'balance'>[] = [
    ...db.invoices
      .filter((i) => i.ownerId === ownerId && i.status === 'Sent')
      .map((i) => ({
        id: `inv-${i.id}`,
        date: i.issued,
        label: `Invoice ${i.number}`,
        amount: invoiceTotal(i),
        kind: 'invoice' as const,
        refId: i.id,
      })),
    ...db.payments
      .filter((p) => p.ownerId === ownerId)
      .map((p) => ({
        id: `pay-${p.id}`,
        date: p.date,
        label: `Payment · ${p.method}`,
        amount: -p.amount,
        kind: 'payment' as const,
        refId: p.id,
      })),
  ].sort((a, b) => (a.date === b.date ? (a.kind === 'invoice' ? -1 : 1) : a.date < b.date ? -1 : 1));
  let bal = 0;
  return rows.map((r) => {
    bal += r.amount;
    return { ...r, balance: Math.round(bal * 100) / 100 };
  });
}

export function balance(db: DB, ownerId: string): number {
  const rows = ledger(db, ownerId);
  return rows.length ? rows[rows.length - 1].balance : 0;
}

export function unreadCount(db: DB, ownerId: string, viewer: 'owner' | 'yard', meId: string): number {
  const t = db.threads.find((x) => x.ownerId === ownerId);
  if (!t) return 0;
  const since = viewer === 'owner' ? t.lastReadByOwner : t.lastReadByYard;
  return t.messages.filter((m) => m.at > since && m.fromId !== meId).length;
}

/** A phone number that stays on one line, instead of being split over two. */
export const phoneText = (number: string | undefined) => number?.trim().replace(/ /g, '\u00a0');

/** A person's name, including people who have since left the yard (for old invoices and payments). */
export function personName(db: DB, id: string): string {
  return db.users.find((u) => u.id === id)?.name ?? db.former?.[id] ?? 'Former member';
}

/** Whether a vaccination given as `newer` replaces `older`: the same vaccine, or the combined flu & tetanus jab for either. */
function covers(newer: string, older: string): boolean {
  const n = newer.trim().toLowerCase();
  const o = older.trim().toLowerCase();
  return n === o || (n === 'equine flu & tetanus' && (o === 'equine flu' || o === 'tetanus'));
}

/**
 * Once a newer jab of the same vaccine is recorded, the older one's booster is no longer due, so it stops
 * showing as overdue and stops sending reminders. Runs whenever vaccinations change.
 */
export function tidyVaccinations(h: {
  vaccinations: { id: string; type: string; date: string; nextDue?: string; snoozedUntil?: string }[];
}) {
  h.vaccinations.forEach((v, i) => {
    if (!v.nextDue) return;
    // Newer means a later date, or the same date but recorded afterwards.
    const replaced = h.vaccinations.some(
      (w, j) => j !== i && covers(w.type, v.type) && (w.date > v.date || (w.date === v.date && j > i)),
    );
    if (replaced) {
      v.nextDue = undefined;
      v.snoozedUntil = undefined;
    }
  });
}

/** Whether a visit has happened: ticked as done, or its day has gone by. */
export function visitDone(v: { done: boolean; date: string }): boolean {
  return v.done || v.date < today();
}

/** An event's time: "10:00", or "10:00–13:00" with an end time. */
export function eventTime(e: { time?: string; endTime?: string }): string {
  if (!e.time) return e.endTime ? `until ${e.endTime}` : '';
  return e.endTime ? `${e.time}–${e.endTime}` : e.time;
}

/** Start times for lessons of a given length, back to back from opening until they no longer fit before closing. */
export function lessonSlots(fromHour: number, toHour: number, minutes: number): string[] {
  const out: string[] = [];
  for (let t = fromHour * 60; t + minutes <= toHour * 60; t += minutes) out.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
  return out;
}

/** A lesson's price for its length: the price the yard set for that length, or worked out from the 30-minute price. */
export function lessonCost(yard: { lessonPrice: number; lessonPrices?: { [minutes: number]: number } }, minutes = 30): number {
  const set = minutes === 30 ? yard.lessonPrice : yard.lessonPrices?.[minutes];
  return set ?? Math.round(((yard.lessonPrice * minutes) / 30) * 100) / 100;
}

/** The lesson lengths a yard can offer, in minutes. */
export const LESSON_LENGTHS = [30, 45, 60] as const;

/** "30 min £35.00 · 45 min £50.00 · 60 min £65.00" */
export function lessonPriceList(yard: { lessonPrice: number; lessonPrices?: { [minutes: number]: number } }): string {
  return LESSON_LENGTHS.map((m) => `${m} min ${money(lessonCost(yard, m))}`).join(' · ');
}

/** Whether a time (HH:MM, default now) falls in quiet hours. Handles hours that run past midnight, e.g. 21:00 to 07:00. */
export function inQuietHours(q: { from: string; to: string } | undefined, at?: string): boolean {
  if (!q || q.from === q.to) return false;
  const d = new Date();
  const t = at ?? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return q.from < q.to ? t >= q.from && t < q.to : t >= q.from || t < q.to;
}

/** Every half hour of the day, for time pickers: 00:00, 00:30 … 23:30. */
export const HALF_HOURS = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);

/** The names of a horse owner's horses at the yard, e.g. "Pip, Bramble" (empty if they have none). */
export function horseNames(db: DB, ownerId: string): string {
  return db.horses
    .filter((h) => h.ownerId === ownerId)
    .map((h) => h.name)
    .join(', ');
}
