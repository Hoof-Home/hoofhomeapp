import type Stripe from 'stripe';

import { ask } from './database.ts';

/** Which of our payments one of Stripe's is for. Anything else in a yard's account is its own business. */
export const ours = (p: Stripe.PaymentIntent): string | undefined => p.metadata.card_payment;

/** Puts down what Stripe says about a payment as it is now, whatever has been put down already. */
export async function settle(s: Stripe, account: string, intent: string): Promise<Stripe.PaymentIntent> {
  const p = await s.paymentIntents.retrieve(intent, { expand: ['latest_charge'] }, { stripeAccount: account });
  const id = ours(p);
  if (id && p.status === 'succeeded') {
    const charge = p.latest_charge as Stripe.Charge;
    const known = await ask<boolean>('card_payment_is', {
      p_payment: id,
      p_account: account,
      p_intent: p.id,
      p_received: p.amount_received,
      p_refunded: charge.amount_refunded,
    });
    if (!known) console.error(`BUG: ${p.id} in ${account} doesn’t match payment ${id}`);
  }
  return p;
}
