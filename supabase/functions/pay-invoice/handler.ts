import type Stripe from 'stripe';

import { ask } from '../_shared/database.ts';
import { fromApp } from '../_shared/fromApp.ts';
import { settle } from '../_shared/payments.ts';
import { standing, stripe } from '../_shared/stripe.ts';

type Begun = {
  problem?: string;
  id: string;
  account: string;
  amount: number;
  /** Hoof & Home's share. 0 if the yard is free for good. */
  fee: number;
  app: string;
  session: string | null;
  invoice: string;
  number: string;
  owed: number;
  yard: string;
};

/**
 * Takes a horse owner to Stripe's page to pay an invoice. How much is worked out by the database, from the invoice: the app
 * only says which one. The money goes to the yard, in its own account with Stripe, less Hoof & Home's share if it pays one.
 */
export default fromApp('pay-invoice', async ({ person, given, app }) => {
  const s = stripe();
  // Usually once. Again if there was a page already, and it's no longer any good.
  for (let go = 0; go < 3; go++) {
    const c = await ask<Begun>('card_payment_begin', {
      p_user: person.id,
      p_yard: given.yard ?? '',
      p_invoice: given.invoice ?? '',
      p_app: app,
    });
    if (c.problem) return { problem: c.problem };
    if (!c.session) {
      if (c.owed === c.amount) return await newPage(s, c);
      // The invoice was changed before this had a page.
      await ask('card_payment_ended', { p_payment: c.id, p_failed: false });
      continue;
    }
    const answer = await pageBefore(s, c);
    if (answer) return answer;
  }
  return { problem: 'We couldn’t open the payment page just now. Try again in a few minutes.' };
});

async function newPage(s: Stripe, c: Begun) {
  const { ready, due } = await standing(s, c.account);
  await ask('card_account_is', { p_account: c.account, p_ready: ready, p_due: due });
  if (!ready) {
    await ask('card_payment_ended', { p_payment: c.id, p_failed: false });
    return { problem: `${c.yard} can’t take cards just now. Pay by bank transfer, or try again later.` };
  }
  const ours = { card_payment: c.id };
  const page = await s.checkout.sessions.create(
    {
      mode: 'payment',
      line_items: [
        { quantity: 1, price_data: { currency: 'gbp', unit_amount: c.amount, product_data: { name: `Invoice ${c.number}` } } },
      ],
      payment_intent_data: {
        ...(c.fee > 0 && { application_fee_amount: c.fee }),
        description: `Invoice ${c.number}, ${c.yard}`,
        metadata: ours,
      },
      metadata: ours,
      success_url: `${c.app}/paid?invoice=${encodeURIComponent(c.invoice)}`,
      cancel_url: `${c.app}/invoice/${encodeURIComponent(c.invoice)}`,
      integration_identifier: 'hoof_invoice_qmzkvtrw',
    },
    // The payment is made in the yard's own account. Asking twice for the same payment gives back the same page.
    { stripeAccount: c.account, idempotencyKey: `hoof-pay-${c.id}` },
  );
  await ask('card_payment_open', { p_payment: c.id, p_session: page.id });
  return { url: page.url };
}

/** They, or somebody on another phone, have been to pay this one before. Nothing if it needs a new page. */
async function pageBefore(s: Stripe, c: Begun) {
  const on = { stripeAccount: c.account };
  const page = await s.checkout.sessions.retrieve(c.session!, {}, on);
  if (page.status === 'open') {
    if (c.owed === c.amount) return { url: page.url };
    // If they pay in the meantime, Stripe won't close it, and next time round it's finished.
    await s.checkout.sessions.expire(page.id, {}, on).catch(() => {});
    const now = await s.checkout.sessions.retrieve(page.id, {}, on);
    if (now.status === 'expired') await ask('card_payment_ended', { p_payment: c.id, p_failed: false });
    return undefined;
  }
  if (page.status === 'complete' && page.payment_intent) {
    const p = await settle(s, c.account, String(page.payment_intent));
    if (p.status === 'succeeded') return { done: true };
    if (p.status === 'processing') return { problem: 'Your payment is already on its way. You’ll hear when it arrives.' };
  }
  await ask('card_payment_ended', { p_payment: c.id, p_failed: page.status === 'complete' });
  return undefined;
}
