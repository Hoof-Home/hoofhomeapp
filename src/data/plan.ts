import { Platform } from 'react-native';

import type { Yard } from './types';
import { MONTHS_LONG, today } from './util';

/**
 * What Hoof & Home costs: one price a month for the whole yard, which the yard pays. Staff and horse owners never pay
 * Hoof & Home anything, though a yard can share its payment between its horse owners on their invoices (see billing.ts).
 *
 * Change the numbers here and they change everywhere in the app. It's the server that takes the money, so it has its own
 * copy of them, in the small functions at the top of supabase/migrations/20270101000000_yard_plans.sql: a new price needs
 * a new migration that changes those too. `npm test` says if the two don't match.
 */

/** What a yard pays each month (£). */
export const MONTHLY_PRICE = 10;

/** The first day anyone pays (YYYY-MM-DD). It's free before then. */
export const PRICE_FROM = '2027-01-01';

/** Free months a yard gets for each other yard that uses its code, once that yard has made its first payment. */
export const REFERRAL_FREE_MONTHS = 3;

/**
 * Whether this copy of the app talks about the price and paying it. The website does. The App Store and Google Play don't
 * let an app ask for money that's paid somewhere else, so an app from there only says how the yard stands.
 */
export const SHOWS_PRICE = Platform.OS === 'web';

/** "£10 a month". */
export const PRICE = `£${Number.isInteger(MONTHLY_PRICE) ? MONTHLY_PRICE : MONTHLY_PRICE.toFixed(2)} a month`;

/** "1 January", which is never split over two lines. */
export const PRICE_FROM_WORDS = `${Number(PRICE_FROM.slice(8))}\u00a0${MONTHS_LONG[Number(PRICE_FROM.slice(5, 7)) - 1]}`;

/** What it costs, in a few words, for the welcome page. Follows the numbers above. */
export function priceWords(now = today()): { title: string; text: string } {
  const text = 'One price for your whole yard, however many horses. Staff and horse owners join free.';
  return now < PRICE_FROM
    ? { title: `${PRICE} from\u00a0${PRICE_FROM_WORDS}`, text: `Free until then. ${text}` }
    : { title: PRICE, text };
}

/** The same for someone about to set up a yard, by the button. */
export function signUpWords(now = today()): string {
  return now < PRICE_FROM
    ? `${PRICE} for your whole yard from ${PRICE_FROM_WORDS}. Free until then.`
    : `${PRICE} for your whole yard. You don’t need a card to sign up.`;
}

/**
 * How a yard stands with its monthly payment.
 *
 * - `free`: nothing to pay yet. The price hasn't started, or it has free months for telling another yard.
 * - `due`: it can set up its payments now.
 * - `waiting`: it would be due, but payments aren't open yet (Stripe isn't connected, or the server hasn't said).
 * - the rest are how its payments are going: see YardPlan in types.ts.
 */
export type Standing = 'free' | 'due' | 'waiting' | 'paying' | 'late' | 'ending' | 'ended';

export function standing(yard: Pick<Yard, 'plan' | 'subscription'>, now = today()): Standing {
  const { on, state } = yard.plan ?? { on: false };
  if (state && state !== 'ended') return state;
  if (now < PRICE_FROM || (yard.subscription?.freeUntil ?? '') > now) return 'free';
  return on ? (state ?? 'due') : 'waiting';
}

/** Whether a yard pays for this month (YYYY-MM), so may share it. Not in a free month, nor while a payment is late. */
export function paysFor(yard: Yard, month: string): boolean {
  const { state, since, next = '' } = yard.plan ?? {};
  if (!state || state === 'late' || !since || month < since.slice(0, 7)) return false;
  return state === 'paying' || month < next.slice(0, 7);
}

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
