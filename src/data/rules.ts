import { autoInvoices } from './billing';
import { gapsText, setupGaps } from './setup';
import { on } from './features';
import { daysUntil, remind, vaccineReminders } from './notify';
import { SHOWS_PRICE, SIZE_WORDS, dayWords, perMonth, priceOf, standing } from './plan';
import type { DB, Role } from './types';
import { addDays, formatDate, invoiceOutstanding, money, today } from './util';

/**
 * Rules that run by the calendar: polite reminders for overdue invoices, farrier visits for horse
 * owners, what the yard pays Hoof & Home, and clearing away farrier payment screenshots 4 days after the visit.
 *
 * They run on the device. In the demo, every rule runs. With the server, each person's device runs only what they
 * may change there: the yard owner's runs everything, a horse owner's runs the rules about their own horses, and
 * staff run none.
 */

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
      remind(d, {
        userId: inv.ownerId,
        kind: 'payment',
        key: `inv-due:${inv.id}:${inv.due}:${week}`,
        title: first ? `A quick reminder about invoice ${inv.number}` : `Invoice ${inv.number} is still open`,
        body: first
          ? `Just a friendly nudge: ${money(left)} was due on ${formatDate(inv.due)}. If you’ve already paid, thank you, and please ignore this.`
          : `${money(left)} from ${formatDate(inv.due)} is still showing as unpaid. If you’ve paid, tap to let ${d.yard.name} know. Any questions, just message us.`,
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
        remind(d, {
          userId: horse.ownerId,
          kind: 'farrier',
          key: `farrier:${v.id}:${v.date}`,
          title: `${horse.name}: farrier booked`,
          body: `${v.practitioner || 'The farrier'} is booked for ${horse.name} on ${when}. ${pay}`,
          href: `/visit?id=${v.id}`,
        }) || added;
    if (daysUntil(v.date, now) <= 1)
      added =
        remind(d, {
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
      remind(d, {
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
 * What the yard pays Hoof & Home: its owner hears once when it's time to set up the payment, once more in the last week that
 * doing it keeps the price it has, and once each time a payment fails. The bell stops asking when that's done. A yard still
 * being set up, or one that's leaving, is left in peace, and so is one that's free for good. If its price changes, it's the
 * server that says so.
 */
export function planReminders(d: DB, now = today()): boolean {
  if (!SHOWS_PRICE || d.yard.setupDone === false || d.yard.closing) return false;
  const tell = (key: string, title: string, body: string) =>
    d.users
      .filter((u) => u.role === 'yard')
      .map((u) => remind(d, { userId: u.id, kind: 'payment', key: `${key}:${u.id}`, title, body, href: PLAN_PAGE }))
      .some(Boolean);
  const state = standing(d.yard, now);
  const { price, keepBy } = priceOf(d, now);
  const cost = perMonth(price);
  if (keepBy && d.yard.plan?.on && (state === 'due' || state === 'free') && daysUntil(keepBy, now) < 7)
    return tell(
      `price-keep:${keepBy}`,
      `Keep your price at ${cost}`,
      `Set up your payment by ${formatDate(keepBy)} and it’s yours for good, however many horses you have. After that it’s ${SIZE_WORDS}.`,
    );
  switch (state) {
    case 'due':
      return tell(
        'price-due',
        'Set up your Hoof & Home payment',
        `It’s ${cost} by card, for your whole yard. ${keepBy ? `Do it by ${dayWords(keepBy)} and that’s your price for good.` : 'It only takes a minute.'}`,
      );
    case 'late':
      return tell(
        `price-late:${d.yard.plan?.next ?? now}`,
        'Your Hoof & Home payment didn’t go through',
        'Check your card, or use another one. Tap to put it right.',
      );
    default: {
      const asking = d.notifications.filter((n) => /^price-(due|keep|late):/.test(n.key) && !n.read);
      for (const n of asking) n.read = n.delivered = true;
      return asking.length > 0;
    }
  }
}

/** Where the yard owner sees and sets up what they pay us. */
const PLAN_PAGE = '/yard-settings?tab=Subscription';

type Rule = (d: DB, now?: string) => boolean;

/** The rules this person's device runs (see the top). Without a role, all of them. */
function rulesFor(db: DB, role?: Role): Rule[] {
  if (role === 'staff') return [];
  const all = role === undefined || role === 'yard';
  return [
    ...(on(db, 'vaccineReminders') ? [vaccineReminders] : []),
    ...(all ? [autoInvoices, invoiceReminders, planReminders] : []),
    farrierNotices,
    clearOldProofs,
    setupReminders,
  ];
}

/**
 * The rules with something to do today, found by trying them on a copy. One that trips over an odd record is left out,
 * so it can't stop the others, or the app.
 */
export function rulesDue(db: DB, now = today(), role?: Role): Rule[] {
  const copy = structuredClone(db);
  return rulesFor(db, role).filter((rule) => {
    try {
      return rule(copy, now);
    } catch (e) {
      console.warn('A reminder was skipped', e);
      return false;
    }
  });
}
