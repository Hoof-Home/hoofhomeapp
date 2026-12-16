import { on } from './features';
import { LIVERY_FEE, setupFeeLines } from './plan';
import type { DB, Horse, Invoice, InvoiceLine, ServiceRequest, User } from './types';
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
  const monthly = db.yard.liveryPrices[h.livery];
  const all = daysInMonth(month);
  const part = days !== undefined && days < all;
  if (part && daily !== undefined && daily > 0) {
    return {
      id: uid('l'),
      description: `${h.livery} livery — ${h.name} (${days} days at ${money(daily)} a day, ${monthName(month, true)})`,
      qty: days!,
      unitPrice: daily,
    };
  }
  return {
    id: uid('l'),
    description: part
      ? `${h.livery} livery — ${h.name} (${days} of ${all} days, ${monthName(month, true)})`
      : `${h.livery} livery — ${h.name} (${monthName(month, true)})`,
    qty: 1,
    unitPrice: part ? partMonth(monthly, days!, month) : monthly,
  };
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

/** What each owner's invoice would hold, before anything is saved. */
export function planRun(db: DB, o: RunOptions) {
  const done = billedFor(db, o.month);
  const owners = db.users.filter((u) => u.role === 'owner' && !done.has(u.id) && (!o.ownerIds || o.ownerIds.includes(u.id)));
  return owners
    .map((u) => {
      const horses = db.horses.filter((h) => h.ownerId === u.id);
      const lines: InvoiceLine[] = horses
        .filter((h) => (o.days?.[h.id] ?? 1) > 0)
        .map((h) => liveryLine(db, h, o.month, o.days?.[h.id], o.daily?.[h.id]));
      const services =
        o.extras && on(db, 'services')
          ? db.serviceRequests.filter((r) => r.ownerId === u.id && !r.invoiced && billableRequest(r))
          : [];
      for (const r of services) {
        const s = db.services.find((x) => x.id === r.serviceId);
        const h = db.horses.find((x) => x.id === r.horseId);
        if (s)
          lines.push({
            id: uid('l'),
            description: `${s.name} — ${h?.name ?? ''} (${formatDate(r.date, { weekday: false })})`,
            qty: r.quantity ?? 1,
            unitPrice: s.price,
          });
      }
      const lessons =
        o.extras && on(db, 'lessons')
          ? db.lessons.filter((l) => l.booking?.ownerId === u.id && !l.booking.invoiced && l.date <= o.issued)
          : [];
      for (const l of lessons) {
        const h = db.horses.find((x) => x.id === l.booking?.horseId);
        lines.push({
          id: uid('l'),
          description: `Lesson${h ? ` — ${h.name}` : ''} (${formatDate(l.date, { weekday: false })}, ${lessonLabel(l.time, l.minutes)})`,
          qty: 1,
          unitPrice: lessonCost(db.yard, l.minutes),
        });
      }
      const due = setupFeeDue(db, u);
      const fee = !!due;
      if (due) for (const l of setupFeeLines(due.amount)) lines.push({ id: uid('l'), ...l });
      return {
        owner: u,
        lines,
        setupFee: fee,
        total: lines.reduce((s, l) => s + l.qty * l.unitPrice, 0),
        serviceIds: services.map((r) => r.id),
        lessonIds: lessons.map((l) => l.id),
      };
    })
    .filter((p) => p.lines.length);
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
  const t = d.threads.find((x) => x.ownerId === inv.ownerId);
  const from = fromId ?? d.users.find((u) => u.role === 'yard')?.id;
  if (t && from) {
    const now = new Date().toISOString();
    t.messages.push({
      id: uid('m'),
      fromId: from,
      body: `New invoice ${inv.number} for ${money(total)}, due ${formatDate(inv.due)}. You'll find it under Account.`,
      at: now,
    });
    t.lastReadByYard = now;
  }
}

/** The yard owner changed an invoice that was already sent: tell the owner, with the new total. */
export function notifyInvoiceChanged(d: DB, inv: Invoice): void {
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

/** A new livery's Hoof & Home set-up fee, to go on their first invoice. */
export function newSetupFee(_d: DB): User['setupFee'] {
  return { amount: LIVERY_FEE, date: today() };
}

/**
 * The set-up fee still to go on this owner's invoice, if any: their own one, or, for an owner who has never had an
 * invoice and has no fee on record, the standard fee, so every first invoice carries it.
 */
export function setupFeeDue(d: DB, u: User): { amount: number; date: string } | undefined {
  if (u.role !== 'owner') return undefined;
  if (u.setupFee) return u.setupFee.invoiceId ? undefined : u.setupFee;
  if (d.invoices.some((i) => i.ownerId === u.id)) return undefined;
  return { amount: LIVERY_FEE, date: today() };
}

/** Marks an owner's set-up fee as billed on this invoice. */
export function billSetupFee(d: DB, ownerId: string, invoiceId: string): void {
  const u = d.users.find((x) => x.id === ownerId);
  if (!u) return;
  if (!u.setupFee) u.setupFee = { amount: LIVERY_FEE, date: today() };
  if (!u.setupFee.invoiceId) u.setupFee.invoiceId = invoiceId;
}

/** Deletes a draft, and frees the services and lessons it had pulled in so they can be billed again. */
export function deleteDraft(d: DB, id: string): void {
  const inv = d.invoices.find((x) => x.id === id);
  if (!inv || inv.status !== 'Draft') return;
  for (const r of d.serviceRequests) if (inv.sources?.services.includes(r.id)) r.invoiced = false;
  for (const l of d.lessons) if (l.booking && inv.sources?.lessons.includes(l.id)) l.booking.invoiced = false;
  const owner = d.users.find((u) => u.id === inv.ownerId);
  if (owner?.setupFee?.invoiceId === inv.id) owner.setupFee.invoiceId = undefined;
  d.invoices = d.invoices.filter((x) => x.id !== id);
}

/** Makes the month's invoices. Returns how many were made and their total. */
export function runInvoices(d: DB, o: RunOptions, fromId?: string): { count: number; total: number; ids: string[] } {
  const plan = planRun(d, o);
  const ids: string[] = [];
  let total = 0;
  for (const p of plan) {
    const inv: Invoice = {
      id: uid('i'),
      number: nextNumber(d.invoices.map((i) => i.number)),
      ownerId: p.owner.id,
      issued: o.issued,
      due: o.due,
      lines: p.lines,
      status: o.send ? 'Sent' : 'Draft',
      period: o.month,
      sources: { services: p.serviceIds, lessons: p.lessonIds, setupFee: p.setupFee || undefined },
    };
    d.invoices.push(inv);
    if (p.setupFee) billSetupFee(d, p.owner.id, inv.id);
    for (const r of d.serviceRequests) if (p.serviceIds.includes(r.id)) r.invoiced = true;
    for (const l of d.lessons) if (l.booking && p.lessonIds.includes(l.id)) l.booking.invoiced = true;
    if (o.send) notifyInvoice(d, inv, fromId);
    ids.push(inv.id);
    total += p.total;
  }
  return { count: plan.length, total, ids };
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
