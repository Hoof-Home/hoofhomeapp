/**
 * Hoof & Home prices. Change the numbers here and they update everywhere in the app
 * (the Subscription page, yard set-up and invoices).
 */

/** What a yard pays once to start using Hoof & Home (£). 0 means free: the app shows "Free for now" and no pay button. */
export const YARD_FEE = 0;

/** What each new livery (horse owner) costs to set up (£). The yard passes it on: it's added to the owner's first invoice. */
export const LIVERY_FEE = 2.99;

/** The line that appears on the owner's first invoice. */
export const LIVERY_FEE_LINE = 'Hoof & Home set-up fee (one-off)';

/**
 * Promo codes a yard can type in on the Subscription page, for money off the one-off yard fee.
 * Add, change or remove codes here. Codes are written in capitals.
 */
export const PROMO_CODES: Record<string, { label: string; percentOff?: number; amountOff?: number }> = {
  LAUNCH20: { label: '20% off your yard fee', percentOff: 20 },
  WELCOME10: { label: '£10 off your yard fee', amountOff: 10 },
};

/** How many free months a yard earns for each other yard that signs up with its referral code. */
export const REFERRAL_FREE_MONTHS = 3;

/** The yard fee after a promo code. */
export function yardFeeWith(promo?: string): number {
  const p = promo ? PROMO_CODES[promo] : undefined;
  if (!p) return YARD_FEE;
  const off = p.percentOff ? (YARD_FEE * p.percentOff) / 100 : (p.amountOff ?? 0);
  return Math.max(0, Math.round((YARD_FEE - off) * 100) / 100);
}

/** A date some whole months later (YYYY-MM-DD). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, d));
  return t.toISOString().slice(0, 10);
}
