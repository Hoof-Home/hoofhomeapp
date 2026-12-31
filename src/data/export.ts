import { liveryPrice, shownLines } from './billing';
import type { DB, User } from './types';

/**
 * Everything a yard holds, or everything about one horse owner, as one CSV file that opens in Excel or Google Sheets.
 * Each kind of record gets its own block: a title row, a header row, then one row per record, then a blank row.
 * Ids that point at a person, horse, stable, paddock or service are written as its name. Photos are left out.
 */

type Row = Record<string, string>;
type Section = { title: string; rows: Row[] };

/** Keys that are app settings, not the person's data. */
const SKIP = new Set(['layout', 'tips', 'password', 'version', 'ownPrices']);

function namer(db: DB): (v: string) => string {
  const names = new Map<string, string>();
  for (const u of db.users) names.set(u.id, u.name);
  for (const [id, name] of Object.entries(db.former ?? {})) if (!names.has(id)) names.set(id, name);
  for (const h of db.horses) names.set(h.id, h.name);
  for (const s of db.stables) names.set(s.id, s.name);
  for (const p of db.paddocks) names.set(p.id, p.name);
  for (const s of db.services) names.set(s.id, s.name);
  return (v) => names.get(v) ?? v;
}

/** One record as flat columns: nested fields become "parent.child"; lists of plain values are joined with "; ". */
function flatten(value: unknown, name: (v: string) => string, prefix = '', out: Row = {}): Row {
  if (value === null || value === undefined) return out;
  if (typeof value === 'string') {
    out[prefix] = value.startsWith('data:') ? '[photo]' : prefix === 'id' ? value : name(value);
  } else if (typeof value === 'number' || typeof value === 'boolean') {
    out[prefix] = String(value);
  } else if (Array.isArray(value)) {
    if (value.every((v) => v === null || typeof v !== 'object')) out[prefix] = value.map((v) => name(String(v))).join('; ');
    else out[prefix] = `${value.length} item${value.length === 1 ? '' : 's'}`;
  } else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SKIP.has(k)) continue;
      flatten(v, name, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

function toRows(section: Section): string[][] {
  if (!section.rows.length) return [[section.title], ['None'], []];
  const cols: string[] = [];
  for (const r of section.rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  return [[section.title], cols, ...section.rows.map((r) => cols.map((c) => r[c] ?? '')), []];
}

function build(db: DB, heading: string, sections: Section[]): string[][] {
  return [[heading], [`Downloaded ${new Date().toLocaleString('en-GB')}`], [], ...sections.flatMap(toRows)];
}

const records = (db: DB, list: object[]) => {
  const name = namer(db);
  return list.map((x) => flatten(x, name));
};

/** Invoice lines and messages live inside other records: these pull them out into their own blocks. */
function invoiceLines(db: DB, invoices: DB['invoices']): Row[] {
  const name = namer(db);
  return invoices.flatMap((inv) =>
    // What a line was made from is the app's own note, so it stays out.
    shownLines(inv).map(({ from: _from, ...l }) => ({ invoice: inv.number, owner: name(inv.ownerId), ...flatten(l, name) })),
  );
}

function threadMessages(db: DB, threads: DB['threads']): Row[] {
  const name = namer(db);
  return threads.flatMap((t) =>
    t.messages.map((m) => ({ conversationWith: name(t.ownerId), from: name(m.fromId), at: m.at, message: m.body })),
  );
}

function groupMessages(db: DB, barns: string[]): Row[] {
  const name = namer(db);
  return (db.barnGroups ?? [])
    .filter((g) => barns.includes(g.barn))
    .flatMap((g) => g.messages.map((m) => ({ group: `${g.barn} group`, from: name(m.fromId), at: m.at, message: m.body })));
}

/** Everything the yard holds, for the yard owner. */
export function yardDataRows(db: DB): string[][] {
  const name = namer(db);
  const { subscription: _s, plan: _p, ...yard } = db.yard;
  // What each horse owner pays a month. The yard's own horses aren't charged.
  const paying = new Set(db.users.filter((u) => u.role === 'owner').map((u) => u.id));
  const horses = db.horses.map((h) => ({ ...h, liveryPrice: paying.has(h.ownerId) ? liveryPrice(db, h) : undefined }));
  return build(db, `${db.yard.name}: all yard data from Hoof & Home`, [
    { title: 'Yard details', rows: [flatten(yard, name)] },
    { title: 'People', rows: records(db, db.users) },
    { title: 'Horses', rows: records(db, horses) },
    { title: 'Stables', rows: records(db, db.stables) },
    { title: 'Paddocks', rows: records(db, db.paddocks) },
    { title: 'Health and care records', rows: records(db, db.visits) },
    { title: 'Owner care requests', rows: records(db, db.careRequests) },
    { title: 'Service requests', rows: records(db, db.serviceRequests) },
    { title: 'Price list', rows: records(db, db.services) },
    { title: 'Invoices', rows: records(db, db.invoices) },
    { title: 'Invoice lines', rows: invoiceLines(db, db.invoices) },
    { title: 'Payments', rows: records(db, db.payments) },
    { title: 'Lessons', rows: records(db, db.lessons) },
    { title: 'Arena bookings', rows: records(db, db.bookings) },
    { title: 'Events', rows: records(db, db.events) },
    { title: 'Noticeboard', rows: records(db, db.updates) },
    { title: 'Messages', rows: threadMessages(db, db.threads) },
    {
      title: 'Barn group messages',
      rows: groupMessages(
        db,
        (db.barnGroups ?? []).map((g) => g.barn),
      ),
    },
  ]);
}

/** Everything about one horse owner and their horses, for that owner. */
/** A person's own download: their details, horses, health and care dates, requests and invoicing. No messages. */
export function ownerDataRows(db: DB, me: User): string[][] {
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const ids = new Set(horses.map((h) => h.id));
  const mine = (x: { ownerId?: string; horseId?: string }) => x.ownerId === me.id || (!!x.horseId && ids.has(x.horseId));
  return build(db, `${me.name}: your data from ${db.yard.name} on Hoof & Home`, [
    { title: 'You', rows: records(db, [me]) },
    { title: 'Your horses', rows: records(db, horses) },
    {
      title: 'Health and care records',
      rows: records(
        db,
        db.visits.filter((v) => ids.has(v.horseId)),
      ),
    },
    { title: 'Your care requests', rows: records(db, db.careRequests.filter(mine)) },
    { title: 'Your service requests', rows: records(db, db.serviceRequests.filter(mine)) },
    {
      title: 'Your invoices',
      rows: records(
        db,
        db.invoices.filter((i) => i.ownerId === me.id),
      ),
    },
    {
      title: 'Invoice lines',
      rows: invoiceLines(
        db,
        db.invoices.filter((i) => i.ownerId === me.id),
      ),
    },
    {
      title: 'Your payments',
      rows: records(
        db,
        db.payments.filter((p) => p.ownerId === me.id),
      ),
    },
  ]);
}

/** A file name like "willowbrook-yard-data-2026-12-16.csv". */
export function dataFileName(who: string, today: string): string {
  const slug = who
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'hoof-and-home'}-data-${today}.csv`;
}
