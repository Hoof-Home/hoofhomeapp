import { on } from './features';
import { postTo } from './messages';
import { paysFor, priceIn } from './plan';
import type { DB, Horse, Invoice, InvoiceLine, Lesson, LineSource, ServiceRequest, User } from './types';
import { addDays, formatDate, invoiceTotal, lessonCost, lessonLabel, money, today, uid } from './util';

/**
 * Invoicing: the monthly run (everyone at once, by hand or on a set day each month), part-month livery,
 * and telling owners when an invoice is ready.
 */

/** The next invoice number after the highest one used, e.g. INV-1007 → INV-1008. */
export function nextNumber(numbers: string[]): string {
  const parsed = numbers.map((n) => n.match(/^(.*?)(\d+)$/)).filter(Boolean) as RegExpMatchArray[];
  if (!parsed.length) return 'INV-1001';
  const best = parsed.reduce((a, b) => (Number(a[2]) > Number(b[2]) ? a : b));
  return `${best[1]}${Number(best[2]) + 1}`;
}

/** "2026-12" for a date. */
export const monthOf = (iso: string) => iso.slice(0, 7);

/** How many days a month has: daysInMonth("2026-02") → 28. */
export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** "December 2026". */
export function monthName(month: string, short = false): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-GB', short ? { month: 'short' } : { month: 'long', year: 'numeric' });
}

/** The month after: "2026-12" → "2027-01". */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** The month before: "2027-01" → "2026-12". */
export function lastMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** The monthly price agreed with a horse's owner in place of the usual one for its livery type, if there is one. */
export function ownPrice(db: DB, h: Horse): number | undefined {
  const own = db.users.find((u) => u.id === h.ownerId)?.ownPrices?.[h.id];
  return own?.livery === h.livery ? own.price : undefined;
}

/** What a horse's livery costs for a full month: its owner's own price, or the usual one for its livery type. */
export const liveryPrice = (db: DB, h: Horse): number => ownPrice(db, h) ?? db.yard.liveryPrices[h.livery];

/** What some horses' livery comes to in a full month. The yard's own horses aren't charged. */
export function monthlyLivery(db: DB, horses: Horse[]): number {
  const paying = new Set(db.users.filter((u) => u.role === 'owner').map((u) => u.id));
  return horses.filter((h) => paying.has(h.ownerId)).reduce((n, h) => n + (liveryPrice(db, h) ?? 0), 0);
}

/** A share of a monthly fee for some of the month's days, to the penny. */
export function partMonth(monthly: number, days: number, month: string): number {
  const all = daysInMonth(month);
  return Math.round(((monthly * Math.min(days, all)) / all) * 100) / 100;
}

/** The monthly fee spread over the month's days, to the penny: the usual daily rate for a part month. */
export function dailyRate(monthly: number, month: string): number {
  return Math.round((monthly / daysInMonth(month)) * 100) / 100;
}

/**
 * One invoice line for a horse's livery: the whole month, or just some days of it. For part of a month the
 * yard owner can set a daily charge; otherwise the days are worked out from the monthly fee.
 */
export function liveryLine(db: DB, h: Horse, month: string, days?: number, daily?: number): InvoiceLine {
  const monthly = liveryPrice(db, h);
  const all = daysInMonth(month);
  const part = days !== undefined && days < all;
  const from = { livery: { horseId: h.id, month } };
  if (part && daily !== undefined && daily > 0) {
    return {
      id: uid('l'),
      description: `${h.livery} livery — ${h.name} (${days} days at ${money(daily)} a day, ${monthName(month, true)})`,
      qty: days!,
      unitPrice: daily,
      from,
    };
  }
  return {
    id: uid('l'),
    description: part
      ? `${h.livery} livery — ${h.name} (${days} of ${all} days, ${monthName(month, true)})`
      : `${h.livery} livery — ${h.name} (${monthName(month, true)})`,
    qty: 1,
    unitPrice: part ? partMonth(monthly, days!, month) : monthly,
    from,
  };
}

/** The line for an extra service: what it was, whose horse and when. None if it's no longer on the price list, as there's no price. */
export function serviceLine(db: DB, r: ServiceRequest): InvoiceLine | undefined {
  const s = db.services.find((x) => x.id === r.serviceId);
  if (!s) return undefined;
  const h = db.horses.find((x) => x.id === r.horseId);
  return {
    id: uid('l'),
    description: `${s.name} — ${h?.name ?? ''} (${formatDate(r.date, { weekday: false })})`,
    qty: r.quantity ?? 1,
    unitPrice: s.price,
    from: { service: r.id },
  };
}

/** The line for a lesson. */
export function lessonLine(db: DB, l: Lesson): InvoiceLine {
  const h = db.horses.find((x) => x.id === l.booking?.horseId);
  return {
    id: uid('l'),
    description: `Lesson${h ? ` — ${h.name}` : ''} (${formatDate(l.date, { weekday: false })}, ${lessonLabel(l.time, l.minutes)})`,
    qty: 1,
    unitPrice: lessonCost(db.yard, l.minutes),
    from: { lesson: l.id },
  };
}

/* ---------- Passing on what the yard pays Hoof & Home ---------- */

/** Who it's shared between: the owners with a horse here. */
export const sharers = (db: DB): User[] =>
  db.users.filter((u) => u.role === 'owner' && db.horses.some((h) => h.ownerId === u.id));

/** What each of them pays for a month (£). It's rounded down, so together they never pay more than the yard does. */
export function shareEach(db: DB, month: string): number {
  return Math.floor((priceIn(db.yard, month) * 100) / Math.max(1, sharers(db).length)) / 100;
}

/** What it says on their invoice, before the month. */
export const SHARE_LINE = 'Hoof & Home app';

/**
 * Hands out the shares for a month, if the yard passes on what it pays: give it an owner, and it gives back their line.
 * Each owner has one share a month, and none are left once they come to what the yard pays, so someone who joins after
 * the others have been invoiced can't tip it over.
 */
export function feeShares(db: DB, month: string): (u: User) => InvoiceLine[] {
  if (!db.yard.shareFee || !paysFor(db.yard, month)) return () => [];
  const had = new Set<string>();
  let left = Math.round(priceIn(db.yard, month) * 100);
  for (const inv of db.invoices)
    for (const l of inv.lines)
      if (l.from?.feeShare === month) {
        had.add(inv.ownerId);
        left -= Math.round(l.qty * l.unitPrice * 100);
      }
  const owners = new Set(sharers(db).map((u) => u.id));
  const each = Math.round(shareEach(db, month) * 100);
  return (u) => {
    const share = Math.min(each, left);
    if (share <= 0 || had.has(u.id) || !owners.has(u.id)) return [];
    had.add(u.id);
    left -= share;
    return [
      {
        id: uid('l'),
        description: `${SHARE_LINE} (${monthName(month, true)})`,
        qty: 1,
        unitPrice: share / 100,
        from: { feeShare: month },
      },
    ];
  };
}

const months = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return y * 12 + m;
};

/**
 * The invoice a horse's livery for a month is already on, whether the monthly run made it or the yard owner did, so
 * nobody is charged twice. Older invoices didn't note which horse a line was for, so those are matched by their words:
 * "Full livery — Bramble (Dec)", on an invoice from around that time.
 */
export function liveryBilled(db: DB, h: Horse, month: string): Invoice | undefined {
  const end = `${monthName(month, true)})`;
  return db.invoices.find(
    (i) =>
      i.ownerId === h.ownerId &&
      i.lines.some((l) =>
        l.from
          ? l.from.livery?.horseId === h.id && l.from.livery.month === month
          : l.description.includes(` livery — ${h.name} (`) &&
            l.description.endsWith(end) &&
            Math.abs(months(monthOf(i.issued)) - months(month)) < 6,
      ),
  );
}

/** In 2026 each new owner's first invoice had a set-up fee on it, and the same amount off: whether this is one of those. */
export const isSetupFee = (l: InvoiceLine) => !!l.from?.setupFee || l.description.startsWith('Hoof & Home setup');

/**
 * An invoice's lines as people see them. An old set-up fee is left out along with the same amount off it, as together
 * they come to nothing. If they don't cancel out, or there's nothing else on the invoice, every line shows.
 */
export function shownLines(inv: Invoice): InvoiceLine[] {
  const rest = inv.lines.filter((l) => !isSetupFee(l));
  return rest.length && Math.abs(sum(inv.lines.filter(isSetupFee))) < 0.005 ? rest : inv.lines;
}

/** What each line on an invoice came from. Lines from before this was kept are matched by their words. */
export function lineSources(db: DB, inv: Invoice): Map<string, LineSource> {
  const found = new Map<string, LineSource>();
  const used = new Set<string>();
  const match = (words: string, ids: string[], line: (id: string) => InvoiceLine | undefined) => {
    const id = ids.find((x) => !used.has(x) && line(x)?.description === words);
    if (id) used.add(id);
    return id;
  };
  for (const l of inv.lines) {
    if (l.from) {
      found.set(l.id, l.from);
      continue;
    }
    const service = match(l.description, inv.sources?.services ?? [], (id) => {
      const r = db.serviceRequests.find((x) => x.id === id);
      return r && serviceLine(db, r);
    });
    if (service) {
      found.set(l.id, { service });
      continue;
    }
    const lesson = match(l.description, inv.sources?.lessons ?? [], (id) => {
      const x = db.lessons.find((y) => y.id === id);
      return x && lessonLine(db, x);
    });
    if (lesson) found.set(l.id, { lesson });
    else if (isSetupFee(l)) found.set(l.id, { setupFee: true });
  }
  return found;
}

/** Owners who already have a livery invoice for this month (from a monthly run). */
export function billedFor(db: DB, month: string): Set<string> {
  return new Set(db.invoices.filter((i) => i.period === month).map((i) => i.ownerId));
}

export type RunOptions = {
  month: string; // YYYY-MM
  issued: string;
  due: string;
  send: boolean; // false: save as drafts to check first
  extras: boolean; // add requested services and lessons not yet billed
  /** Owners to invoice; all with horses when left out. */
  ownerIds?: string[];
  /** Days to charge per horse, when less than the whole month (e.g. a horse that arrived mid-month). */
  days?: Record<string, number>;
  /** A daily charge per horse for those part months, in place of the share of the monthly fee. */
  daily?: Record<string, number>;
};

/** An extra service goes on the owner's invoice once the yard has accepted it or ticked it done. */
export function billableRequest(r: ServiceRequest): boolean {
  return r.status === 'Confirmed' || r.status === 'Done';
}

/** The extras and lessons someone has had that aren't on an invoice yet. A lesson counts once its day has come. */
export function waitingToBill(db: DB, ownerId: string, upTo = today()): InvoiceLine[] {
  return [
    ...(on(db, 'services') ? db.serviceRequests : [])
      .filter((r) => r.ownerId === ownerId && !r.invoiced && billableRequest(r))
      .flatMap((r) => serviceLine(db, r) ?? []),
    ...(on(db, 'lessons') ? db.lessons : [])
      .filter((l) => l.booking?.ownerId === ownerId && !l.booking.invoiced && l.date <= upTo)
      .map((l) => lessonLine(db, l)),
  ];
}

/** What each owner's invoice would hold, before anything is saved. */
export function planRun(db: DB, o: RunOptions) {
  const done = billedFor(db, o.month);
  const owners = db.users.filter((u) => u.role === 'owner' && !done.has(u.id) && (!o.ownerIds || o.ownerIds.includes(u.id)));
  const share = feeShares(db, o.month);
  return owners
    .map((u) => {
      const lines: InvoiceLine[] = db.horses
        // A horse whose livery is already on an invoice made by hand isn't charged again.
        .filter((h) => h.ownerId === u.id && (o.days?.[h.id] ?? 1) > 0 && !liveryBilled(db, h, o.month))
        .map((h) => liveryLine(db, h, o.month, o.days?.[h.id], o.daily?.[h.id]));
      const livery = lines.length > 0;
      if (o.extras) lines.push(...waitingToBill(db, u.id, o.issued));
      // Their share of what the yard pays Hoof & Home goes with their livery, never by itself.
      if (livery) lines.push(...share(u));
      return { owner: u, lines, total: sum(lines) };
    })
    .filter((p) => p.lines.length);
}

/** What some lines come to. */
export const sum = (lines: { qty: number; unitPrice: number }[]) => lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);

export type NewInvoice = {
  /** Given when the page needs to open it straight afterwards. */
  id?: string;
  ownerId: string;
  lines: InvoiceLine[];
  issued: string;
  due: string;
  note?: string;
  /** False keeps it as a draft, which only the yard owner sees. */
  send: boolean;
  /** Set by the monthly run: the month (YYYY-MM) it's the livery invoice for. */
  period?: string;
};

/**
 * Makes an invoice. The extras and lessons its lines came from are marked as billed, and only those: the list is worked
 * out from the lines themselves, so nothing left off can be counted as charged.
 */
export function addInvoice(d: DB, v: NewInvoice, fromId?: string): Invoice {
  const services = v.lines.flatMap((l) => l.from?.service ?? []);
  const lessons = v.lines.flatMap((l) => l.from?.lesson ?? []);
  const inv: Invoice = {
    id: v.id ?? uid('i'),
    number: nextNumber(d.invoices.map((i) => i.number)),
    ownerId: v.ownerId,
    issued: v.issued,
    due: v.due,
    lines: v.lines,
    status: v.send ? 'Sent' : 'Draft',
    note: v.note?.trim() || undefined,
    period: v.period,
    sources: { services, lessons },
  };
  d.invoices.push(inv);
  for (const r of d.serviceRequests) if (services.includes(r.id)) r.invoiced = true;
  for (const l of d.lessons) if (l.booking && lessons.includes(l.id)) l.booking.invoiced = true;
  if (v.send) notifyInvoice(d, inv, fromId);
  return inv;
}

/**
 * Changes an invoice. Extras and lessons taken off it can go on another one (`billLater`), or aren't charged for at all.
 * If it's already been sent, the owner is told what the total is now.
 */
export function changeInvoice(
  d: DB,
  id: string,
  v: { lines: InvoiceLine[]; note?: string; due: string },
  billLater: boolean,
): void {
  const inv = d.invoices.find((x) => x.id === id);
  if (!inv) return;
  const off = takenOff(d, inv, v.lines);
  const services = off.flatMap((x) => x.from.service ?? []);
  const lessons = off.flatMap((x) => x.from.lesson ?? []);
  if (billLater) {
    for (const r of d.serviceRequests) if (services.includes(r.id)) r.invoiced = false;
    for (const l of d.lessons) if (l.booking && lessons.includes(l.id)) l.booking.invoiced = false;
  }
  if (inv.sources) {
    inv.sources.services = inv.sources.services.filter((x) => !services.includes(x));
    inv.sources.lessons = inv.sources.lessons.filter((x) => !lessons.includes(x));
  }
  inv.lines = v.lines;
  inv.note = v.note?.trim() || undefined;
  inv.due = v.due;
  if (inv.status === 'Sent') {
    inv.edited = today();
    notifyInvoiceChanged(d, inv);
  }
}

/** The extras and lessons on an invoice that aren't among its new lines. */
export function takenOff(db: DB, inv: Invoice, lines: InvoiceLine[]): { line: InvoiceLine; from: LineSource }[] {
  const from = lineSources(db, inv);
  return inv.lines.flatMap((line) => {
    const source = from.get(line.id);
    return source && (source.service || source.lesson) && !lines.some((l) => l.id === line.id) ? [{ line, from: source }] : [];
  });
}

/** Tells the owner their invoice is ready (in their inbox and as a push), and drops a note in their messages. */
export function notifyInvoice(d: DB, inv: Invoice, fromId?: string): void {
  const total = invoiceTotal(inv);
  if (!d.notifications.some((n) => n.key === `inv-sent:${inv.id}`)) {
    d.notifications.push({
      id: uid('n'),
      userId: inv.ownerId,
      kind: 'payment',
      key: `inv-sent:${inv.id}`,
      title: `Your invoice from ${d.yard.name} is ready`,
      body: `${inv.number} for ${money(total)}, due ${formatDate(inv.due)}. Tap to see it and pay.`,
      at: new Date().toISOString(),
      href: `/invoice/${inv.id}`,
      read: false,
      delivered: false,
    });
  }
  const from = fromId ?? d.users.find((u) => u.role === 'yard')?.id;
  if (from)
    postTo(
      d,
      inv.ownerId,
      from,
      `New invoice ${inv.number} for ${money(total)}, due ${formatDate(inv.due)}. You’ll find it under Account.`,
    );
}

/** The yard owner changed an invoice that was already sent: tell the owner, with the new total. */
export function notifyInvoiceChanged(d: DB, inv: Invoice): void {
  // Someone who has left the yard has no inbox here any more.
  if (!d.users.some((u) => u.id === inv.ownerId)) return;
  const total = invoiceTotal(inv);
  d.notifications.push({
    id: uid('n'),
    userId: inv.ownerId,
    kind: 'payment',
    key: `inv-edit:${inv.id}:${Date.now()}`,
    title: `Invoice ${inv.number} has been updated`,
    body: `${d.yard.name} corrected your invoice. The total is now ${money(total)}, due ${formatDate(inv.due)}.`,
    at: new Date().toISOString(),
    href: `/invoice/${inv.id}`,
    read: false,
    delivered: false,
  });
}

/** Sends a draft: marks it sent today and tells the owner. */
export function sendInvoice(d: DB, id: string, fromId?: string): void {
  const inv = d.invoices.find((x) => x.id === id);
  if (!inv || inv.status === 'Sent') return;
  inv.status = 'Sent';
  inv.issued = today();
  notifyInvoice(d, inv, fromId);
}

/** Deletes a draft, and frees the services and lessons it had pulled in so they can be billed again. */
export function deleteDraft(d: DB, id: string): void {
  const inv = d.invoices.find((x) => x.id === id);
  if (!inv || inv.status !== 'Draft') return;
  for (const r of d.serviceRequests) if (inv.sources?.services.includes(r.id)) r.invoiced = false;
  for (const l of d.lessons) if (l.booking && inv.sources?.lessons.includes(l.id)) l.booking.invoiced = false;
  d.invoices = d.invoices.filter((x) => x.id !== id);
}

/** Makes the month's invoices. Returns how many were made and their total. */
export function runInvoices(d: DB, o: RunOptions, fromId?: string): { count: number; total: number; ids: string[] } {
  const plan = planRun(d, o);
  const ids = plan.map(
    (p) =>
      addInvoice(d, { ownerId: p.owner.id, lines: p.lines, issued: o.issued, due: o.due, send: o.send, period: o.month }, fromId)
        .id,
  );
  return { count: plan.length, total: plan.reduce((s, p) => s + p.total, 0), ids };
}

/**
 * Automatic monthly invoices: on the yard's chosen day each month (or the first time the app runs after it), makes
 * that month's invoices once, and tells the yard owner. With a server this runs at the start of the day.
 */
export function autoInvoices(d: DB, now = today()): boolean {
  const a = d.yard.autoInvoice;
  if (!a?.on || !on(d, 'billing')) return false;
  const month = monthOf(now);
  if (a.lastRun === month || (a.startFrom && month < a.startFrom) || Number(now.slice(8, 10)) < a.day) return false;
  const issued = `${month}-${String(a.day).padStart(2, '0')}`;
  const r = runInvoices(d, { month, issued, due: addDays(issued, a.dueDays), send: a.send, extras: a.extras });
  a.lastRun = month;
  a.run = uid('run');
  for (const u of d.users.filter((x) => x.role === 'yard')) {
    d.notifications.push({
      id: uid('n'),
      userId: u.id,
      kind: 'payment',
      key: `auto-inv:${month}`,
      title: r.count
        ? `${monthName(month)} invoices ${a.send ? 'sent' : 'ready to check'}`
        : `No ${monthName(month)} invoices needed`,
      body: r.count
        ? a.send
          ? `${r.count} invoice${r.count === 1 ? '' : 's'} for ${money(r.total)} went to your horse owners.`
          : `${r.count} draft invoice${r.count === 1 ? '' : 's'} for ${money(r.total)} are waiting in Billing. Check them, then send.`
        : 'Everyone was already invoiced for this month.',
      at: new Date().toISOString(),
      href: '/yard/billing',
      read: false,
      delivered: false,
    });
  }
  return true;
}
