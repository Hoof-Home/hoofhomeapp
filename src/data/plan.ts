/**
 * Hoof & Home prices. Change the numbers here and they update everywhere in the app
 * (the Subscription page, yard set-up and invoices).
 */

/** What a yard pays once to start using Hoof & Home (£). 0 means free: the app shows "Free for now" and no pay button. */
export const YARD_FEE = 0;

/** What each new livery (horse owner) costs to set up (£). The yard passes it on: it's added to the owner's first invoice. */
export const LIVERY_FEE = 2;

/** The line that appears on the owner's first invoice. */
export const LIVERY_FEE_LINE = 'Hoof & Home setup';

/**
 * Money off the set-up fee, in percent: 100 means free. It shows on the first invoice as a second line taking the
 * discount off, so owners see the fee and that it's waived. Set to 0 to charge the full fee.
 */
export const LIVERY_FEE_PERCENT_OFF = 100;

/** What the set-up fee actually costs after the discount (£). */
export function liveryFeeAfterDiscount(amount = LIVERY_FEE): number {
  return Math.round(amount * (100 - LIVERY_FEE_PERCENT_OFF)) / 100;
}

/** The invoice lines for a set-up fee: the fee, then the discount (if any) as a minus line. */
export function setupFeeLines(amount: number): { description: string; qty: number; unitPrice: number }[] {
  const off = Math.round(amount * LIVERY_FEE_PERCENT_OFF) / 100;
  return [
    { description: LIVERY_FEE_LINE, qty: 1, unitPrice: amount },
    ...(off > 0 ? [{ description: `${LIVERY_FEE_LINE} — ${LIVERY_FEE_PERCENT_OFF}% off for now`, qty: 1, unitPrice: -off }] : []),
  ];
}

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

/** What it costs, in a few words, for the welcome page. Follows the numbers above. */
export function priceWords(): { title: string; text: string } {
  const fee = liveryFeeAfterDiscount();
  const pounds = (n: number) => (Number.isInteger(n) ? `£${n}` : `£${n.toFixed(2)}`);
  const livery = fee > 0 ? ` Each new horse owner is ${pounds(fee)} to set up, once, on their first invoice.` : '';
  return YARD_FEE > 0
    ? {
        title: `${pounds(YARD_FEE)}, once`,
        text: `One payment for your yard and no monthly charge.${livery} Staff are always free.`,
      }
    : { title: 'Free for now', text: `No set-up fee for your yard and no monthly charge.${livery} Staff are always free.` };
}

/** A date some whole months later (YYYY-MM-DD). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, d));
  return t.toISOString().slice(0, 10);
}
