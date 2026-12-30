import { Platform } from 'react-native';

import type { Yard } from './types';
import { MONTHS_LONG, today } from './util';

/**
 * What Hoof & Home costs: one price a month for the whole yard, which the yard pays. Staff and horse owners never pay
 * Hoof & Home anything, though a yard can share its payment between its horse owners on their invoices (see billing.ts).
 * Yards that signed up before the price began never pay either: they stay free for good.
 *
 * Change the numbers here and they change everywhere in the app. It's the server that takes the money, so it has its own
 * copy of them, in the small functions at the top of supabase/migrations/20270101000000_yard_plans.sql: a new price needs
 * a new migration that changes those too. `npm test` says if the two don't match.
 */

/** What a yard pays each month (£). */
export const MONTHLY_PRICE = 10;

/**
 * The first day anyone pays (YYYY-MM-DD). Yards that sign up before then stay free for good, which the terms of use promise in
 * so many words (policies.ts).
 */
export const PRICE_FROM = '2027-01-02';

/** When the free months end for a yard that's free for good: the last day there is. */
export const FOR_GOOD = '9999-12-31';

/** Free months a yard gets for each other yard that uses its code, once that yard has made its first payment. */
export const REFERRAL_FREE_MONTHS = 3;

/**
 * Whether this copy of the app talks about the price and paying it. The website does. The App Store and Google Play don't
 * let an app ask for money that's paid somewhere else, so an app from there only says how the yard stands.
 */
export const SHOWS_PRICE = Platform.OS === 'web';

/** "£10 a month". */
export const PRICE = `£${Number.isInteger(MONTHLY_PRICE) ? MONTHLY_PRICE : MONTHLY_PRICE.toFixed(2)} a month`;

/** "2 January", which is never split over two lines. */
export const PRICE_FROM_WORDS = `${Number(PRICE_FROM.slice(8))}\u00a0${MONTHS_LONG[Number(PRICE_FROM.slice(5, 7)) - 1]}`;

/** What it costs, in a few words, for the welcome page. Follows the numbers above. */
export function priceWords(now = today()): { title: string; text: string } {
  const text = 'One price for your whole yard, however many horses. Staff and horse owners join free.';
  return now < PRICE_FROM
    ? { title: `${PRICE} from\u00a0${PRICE_FROM_WORDS}`, text: `Sign your yard up before then and it’s free for good. ${text}` }
    : { title: PRICE, text };
}

/** The same for someone about to set up a yard, by the button. */
export function signUpWords(now = today()): string {
  return now < PRICE_FROM
    ? `Free for good if you sign up before ${PRICE_FROM_WORDS}. From then it’s ${PRICE} for new yards.`
    : `${PRICE} for your whole yard. You don’t need a card to sign up.`;
}

/**
 * Whether a yard is free for good, as it signed up before the price began. The server marks each one that is. When it signed
 * up says so too, so that nobody is asked to pay by mistake if the server hasn't been given the file that marks them.
 */
export const freeForGood = ({ subscription, signedUp }: Pick<Yard, 'subscription' | 'signedUp'>): boolean =>
  subscription?.freeUntil === FOR_GOOD || (!!signedUp && signedUp < PRICE_FROM);

/**
 * How a yard stands with its monthly payment.
 *
 * - `always`: free for good, as it signed up before the price began. So is every yard that's here before then.
 * - `free`: nothing to pay yet, as it has free months for telling another yard.
 * - `due`: it can set up its payments now.
 * - `waiting`: it would be due, but payments aren't open yet (Stripe isn't connected, or the server hasn't said).
 * - the rest are how its payments are going: see YardPlan in types.ts.
 */
export type Standing = 'always' | 'free' | 'due' | 'waiting' | 'paying' | 'late' | 'ending' | 'ended';

export function standing(yard: Pick<Yard, 'plan' | 'subscription' | 'signedUp'>, now = today()): Standing {
  const { on, state, trying } = yard.plan ?? { on: false };
  if (state && state !== 'ended') return state;
  if (!trying) {
    if (now < PRICE_FROM || freeForGood(yard)) return 'always';
    if ((yard.subscription?.freeUntil ?? '') > now) return 'free';
  }
  return on ? (state ?? 'due') : 'waiting';
}

/** Whether a yard pays for this month (YYYY-MM), so may share it. Not in a free month, nor while a payment is late. */
export function paysFor(yard: Yard, month: string): boolean {
  const { state, since, next = '' } = yard.plan ?? {};
  if (!state || state === 'late' || !since || month < since.slice(0, 7)) return false;
  return state === 'paying' || month < next.slice(0, 7);
}

/** Whether a code earns free months, going by the yard that uses it and the one it's from. Not if either is free for good. */
export const earns = (...yards: Yard[]): boolean => !yards.some(freeForGood);

/** The day its free months run until, with those for one more yard: on from any it has, or from its next payment. */
export function oneMoreFree(yard: Yard, now = today()): string {
  const next = yard.plan?.state === 'paying' ? (yard.plan.next ?? '') : '';
  const from = [now, PRICE_FROM, yard.subscription?.freeUntil ?? '', next].reduce((a, b) => (b > a ? b : a));
  return addMonths(from, REFERRAL_FREE_MONTHS);
}

/** A date some whole months later (YYYY-MM-DD): 30 November and 3 months is the last day of February. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}
