import { Platform } from 'react-native';

import type { Yard, YardPlan } from './types';
import { MONTHS_LONG, addDays, today } from './util';

/**
 * What Hoof & Home costs: a price a month for the whole yard, which the yard pays. Staff and horse owners never pay
 * Hoof & Home anything, though a yard can share its payment between its horse owners on their invoices (see billing.ts).
 *
 * - Yards that signed up before PRICE_FROM never pay either: they stay free for good.
 * - Those that have their card in before SIZES_FROM pay MONTHLY_PRICE for good, however many horses they come to have.
 * - The rest pay by how many horses they have: see SIZES.
 *
 * Change the numbers here and they change everywhere in the app. It's the server that takes the money, so it has its own
 * copy of them, in the small functions at the top of 20270101000000_yard_plans.sql and 20270201000000_prices_by_size.sql, in
 * supabase/migrations: a new price needs a new migration that changes those too. So does public/unsent/index.html, a page for
 * sharing that isn't part of the app. `npm test` says if they don't match.
 */

/** What a yard pays each month (£) if its card is in before SIZES_FROM. */
export const MONTHLY_PRICE = 10;

/**
 * The first day anyone pays (YYYY-MM-DD). Yards that sign up before then stay free for good, which the terms of use promise in
 * so many words (policies.ts).
 */
export const PRICE_FROM = '2027-01-02';

/** The first day (YYYY-MM-DD) that a yard setting up its payment pays by how many horses it has. */
export const SIZES_FROM = '2027-02-01';

/** What that is each month (£), for up to this many horses. The last is for any more than that. */
export const SIZES = [
  { upTo: 20, price: 10 },
  { upTo: 40, price: 25 },
  { upTo: Infinity, price: 45 },
];

/** When the free months end for a yard that's free for good: the last day there is. */
export const FOR_GOOD = '9999-12-31';

/** Free months a yard gets for each other yard that uses its code, once that yard has made its first payment. */
export const REFERRAL_FREE_MONTHS = 3;

/**
 * Whether this copy of the app talks about the price and paying it. The website does. The App Store and Google Play don't
 * let an app ask for money that's paid somewhere else, so an app from there only says how the yard stands.
 */
export const SHOWS_PRICE = Platform.OS === 'web';

const pounds = (price: number) => `£${Number.isInteger(price) ? price : price.toFixed(2)}`;

/** "£10 a month". */
export const perMonth = (price: number) => `${pounds(price)} a month`;
export const PRICE = perMonth(MONTHLY_PRICE);

/** "2 January", which is never split over two lines. */
export const dayWords = (iso: string) => `${Number(iso.slice(8))}\u00a0${MONTHS_LONG[Number(iso.slice(5, 7)) - 1]}`;
export const PRICE_FROM_WORDS = dayWords(PRICE_FROM);

/** The last day (YYYY-MM-DD) to have a card in and pay MONTHLY_PRICE for good. */
const KEEP_BY = addDays(SIZES_FROM, -1);

/** "£10 for up to 20 horses, £25 for 21 to 40, £45 for more than 40". */
export const SIZE_WORDS = SIZES.map(({ upTo, price }, i) => {
  const below = i ? SIZES[i - 1].upTo : 0;
  return `${pounds(price)} for ${!i ? `up to ${upTo} horses` : upTo < Infinity ? `${below + 1} to ${upTo}` : `more than ${below}`}`;
}).join(', ');

/** What it costs, in a few words, for the welcome page. Follows the numbers above. */
export function priceWords(now = today()): { title: string; text: string } {
  const people = 'Staff and horse owners join free.';
  const one = 'One price for your whole yard, however many horses';
  if (now < PRICE_FROM)
    return {
      title: `${PRICE} from\u00a0${PRICE_FROM_WORDS}`,
      text: `Sign your yard up before then and it’s free for good. ${one}. ${people}`,
    };
  return now < SIZES_FROM
    ? { title: PRICE, text: `${one}, and yours for good if your card’s in by ${dayWords(KEEP_BY)}. ${people}` }
    : { title: `From ${perMonth(SIZES[0].price)}`, text: `${SIZE_WORDS}. ${people}` };
}

/** The same for someone about to set up a yard, by the button. */
export function signUpWords(now = today()): string {
  if (now < PRICE_FROM) return `Free for good if you sign up before ${PRICE_FROM_WORDS}. From then it’s ${PRICE} for new yards.`;
  return now < SIZES_FROM
    ? `${PRICE} for your whole yard, and yours for good if your card’s in by ${dayWords(KEEP_BY)}. You don’t need one to sign up.`
    : `Each month it’s ${SIZE_WORDS}. You don’t need a card to sign up.`;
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

/** What a yard pays each month, and why it's that. */
export type YardPrice = {
  /** Each month (£): what it pays now, or would if it set its payment up today. */
  price: number;
  /** It goes by how many horses it has. If not, it's one price however many that is. */
  bySize?: boolean;
  /** It's one price for good, as its card was in soon enough. */
  kept?: boolean;
  /** The last day (YYYY-MM-DD) that it can put its card in and have that. */
  keepBy?: string;
  /** What it changes to (£) with its next payment. */
  next?: number;
};

type Sized = { yard: Pick<Yard, 'plan'>; horses: { length: number } };

export function priceOf({ yard, horses }: Sized, now = today()): YardPrice {
  const { state, price, was, kept, keepBy = '' } = yard.plan ?? {};
  // The server only says once it has been given the file that makes the price go by size, and until then it charges this.
  if (price === undefined) return { price: MONTHLY_PRICE };
  // Once it has started, that's what Stripe takes, whatever it would be now.
  if (state && state !== 'ended') {
    const last = was?.[was.length - 1];
    const coming = last && last.until > now ? { price: last.price, next: price } : { price };
    return { ...coming, kept, bySize: !kept && SIZES.some((s) => s.price === price) };
  }
  if (kept) return { price: MONTHLY_PRICE, kept };
  if (keepBy >= now) return { price: MONTHLY_PRICE, keepBy };
  return { price: SIZES.find((s) => horses.length <= s.upTo)!.price, bySize: true };
}

/** What a yard that pays does so in this month (YYYY-MM), in £. */
export const priceIn = ({ plan }: Yard, month: string): number =>
  plan?.was?.find((w) => month < w.until.slice(0, 7))?.price ?? plan?.price ?? MONTHLY_PRICE;

/** How a new yard's payments stand, for the sample, which has no server to say. */
export const newPlan = (now = today()): YardPlan => ({
  on: true,
  price: MONTHLY_PRICE,
  keepBy: now < SIZES_FROM ? KEEP_BY : undefined,
});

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
