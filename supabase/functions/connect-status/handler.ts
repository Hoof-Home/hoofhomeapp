import { ask } from '../_shared/database.ts';
import { fromApp } from '../_shared/fromApp.ts';
import { standing, stripe } from '../_shared/stripe.ts';

/** How a yard's card payments stand, for its owner, asking Stripe there and then: whether it can be paid, and its money. */
export default fromApp('connect-status', async ({ person, given }) => {
  const yard = await ask<{ problem?: string; account: string | null }>('card_yard', { p_user: person.id, p_yard: given.yard ?? '' });
  if (yard.problem) return { on: false };
  if (!yard.account) return { on: true, ready: false, started: false, due: false };

  const s = stripe();
  const { ready, due } = await standing(s, yard.account);
  await ask('card_account_is', { p_account: yard.account, p_ready: ready, p_due: due });
  if (!ready) return { on: true, ready, started: true, due };

  const [balance, payouts] = await Promise.all([
    s.balance.retrieve({}, { stripeAccount: yard.account }),
    s.payouts.list({ limit: 1 }, { stripeAccount: yard.account }),
  ]);
  const pounds = (all: { currency: string; amount: number }[]) => all.filter((b) => b.currency === 'gbp').reduce((n, b) => n + b.amount, 0);
  const last = payouts.data[0];
  return {
    on: true,
    ready,
    started: true,
    due,
    // In pence. What's on its way to the bank isn't in the balance any more.
    balance: pounds(balance.available) + pounds(balance.pending),
    payout: last && {
      amount: last.amount,
      status: last.status,
      arrives: new Date(last.arrival_date * 1000).toISOString().slice(0, 10),
    },
  };
});
