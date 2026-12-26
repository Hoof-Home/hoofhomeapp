import { autoInvoices } from './billing';
import { gapsText, setupGaps } from './setup';
import { on } from './features';
import { daysUntil, vaccineReminders } from './notify';
import type { AppNotification, DB, Role } from './types';
import { addDays, formatDate, invoiceOutstanding, money, today, uid } from './util';

/**
 * Rules that run by the calendar: polite reminders for overdue invoices, farrier visits for horse
 * owners, and clearing away farrier payment screenshots 4 days after the visit.
 *
 * They run on the device. In the demo, every rule runs. With the server, each person's device runs only what they
 * may change there: the yard owner's runs everything, a horse owner's runs the rules about their own horses, and
 * staff run none.
 */

type New = Omit<AppNotification, 'id' | 'at' | 'read' | 'delivered'>;
function add(d: DB, n: New): boolean {
  if (d.notifications.some((x) => x.key === n.key)) return false;
  d.notifications.push({ ...n, id: uid('n'), at: new Date().toISOString(), read: false, delivered: false });
  return true;
}

/** Overdue invoices: a gentle note the day after the due date, then once a week while anything is left to pay. */
export function invoiceReminders(d: DB, now = today()): boolean {
  if (!on(d, 'billing')) return false;
  let added = false;
  for (const inv of d.invoices) {
    if (inv.status !== 'Sent' || inv.due >= now) continue;
    const left = invoiceOutstanding(d, inv);
    if (left < 0.005) continue;
    const late = -daysUntil(inv.due, now);
    const week = Math.floor((late - 1) / 7);
    const first = week === 0;
    added =
      add(d, {
        userId: inv.ownerId,
        kind: 'payment',
        key: `inv-due:${inv.id}:${inv.due}:${week}`,
        title: first ? `A quick reminder about invoice ${inv.number}` : `Invoice ${inv.number} is still open`,
        body: first
          ? `Just a friendly nudge: ${money(left)} was due on ${formatDate(inv.due)}. If you've already paid, thank you, and please ignore this.`
          : `${money(left)} from ${formatDate(inv.due)} is still showing as unpaid. If you've paid, tap to let ${d.yard.name} know. Any questions, just message us.`,
        href: `/invoice/${inv.id}`,
      }) || added;
  }
  return added;
}

/** Farrier visits: tell the horse owner when one is booked, and again the day before. */
export function farrierNotices(d: DB, now = today()): boolean {
  let added = false;
  for (const v of d.visits) {
    if (v.kind !== 'Farrier' || v.done || v.date < now) continue;
    const horse = d.horses.find((h) => h.id === v.horseId);
    if (!horse) continue;
    // They've already heard that it's moved to this day.
    const moved = d.notifications.some((n) => n.key.startsWith('visit-moved:') && n.key.includes(`${v.id}:${v.date}`));
    const when = `${formatDate(v.date)}${v.time ? ` at ${v.time}` : ''}`;
    const pay = 'You pay the farrier direct. Once you have, upload a screenshot so the yard can see.';
    if (!moved)
      added =
        add(d, {
          userId: horse.ownerId,
          kind: 'farrier',
          key: `farrier:${v.id}:${v.date}`,
          title: `${horse.name}: farrier booked`,
          body: `${v.practitioner || 'The farrier'} is booked for ${horse.name} on ${when}. ${pay}`,
          href: `/visit?id=${v.id}`,
        }) || added;
    if (daysUntil(v.date, now) <= 1)
      added =
        add(d, {
          userId: horse.ownerId,
          kind: 'farrier',
          key: `farrier-soon:${v.id}:${v.date}`,
          title: `${horse.name}: farrier ${v.date === now ? 'today' : 'tomorrow'}`,
          body: `${v.practitioner || 'The farrier'} is coming ${v.date === now ? 'today' : 'tomorrow'}${v.time ? ` at ${v.time}` : ''}. ${pay}`,
          href: `/visit?id=${v.id}`,
        }) || added;
  }
  return added;
}

/** Payment screenshots are only kept until 4 days after the appointment. */
export function clearOldProofs(d: DB, now = today()): boolean {
  let changed = false;
  for (const v of d.visits)
    if (v.paymentProof && addDays(v.date, 4) <= now) {
      v.paymentProof = undefined;
      changed = true;
    }
  return changed;
}

/** New horse owners: a reminder each day until their horse's set-up is complete, then no more. */
export function setupReminders(d: DB, now = today()): boolean {
  let changed = false;
  for (const u of d.users) {
    if (u.role !== 'owner' || !u.setupDue) continue;
    const gaps = setupGaps(d, u);
    if (!gaps.length) {
      u.setupDue = false;
      changed = true;
      continue;
    }
    const n = gaps.reduce((s, g) => s + g.missing.length, 0);
    const horse = gaps.find((g) => g.horseId)?.label;
    changed =
      add(d, {
        userId: u.id,
        kind: 'setup',
        key: `setup:${u.id}:${now}`,
        title: horse
          ? `Finish setting up ${horse}`
          : gaps.some((g) => g.missing.includes('add your horse'))
            ? `Add your horse to ${d.yard.name}`
            : 'Add your mobile and next of kin',
        body: `${n} thing${n === 1 ? '' : 's'} left: ${gapsText(gaps)}. It only takes a few minutes.`,
        href: '/setup/horse',
      }) || changed;
  }
  return changed;
}

/**
 * Runs the calendar rules. Returns true if anything changed. With `role`, only the rules that person may run (see
 * above); without it, all of them.
 */
export function dailyRules(d: DB, now = today(), role?: Role): boolean {
  if (role === 'staff') return false;
  const all = role === undefined || role === 'yard';
  let changed = false;
  if (on(d, 'vaccineReminders')) changed = vaccineReminders(d, now) || changed;
  if (all) changed = autoInvoices(d, now) || changed;
  if (all) changed = invoiceReminders(d, now) || changed;
  changed = farrierNotices(d, now) || changed;
  changed = clearOldProofs(d, now) || changed;
  changed = setupReminders(d, now) || changed;
  return changed;
}

/** Whether dailyRules would change anything: lets callers skip a needless save. */
export function hasRulesDue(db: DB, now = today(), role?: Role): boolean {
  return dailyRules(structuredClone(db), now, role);
}
