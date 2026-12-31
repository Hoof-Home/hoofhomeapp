import { ask } from '../_shared/database.ts';
import { appAt, fromApp } from '../_shared/fromApp.ts';
import { stripe } from '../_shared/stripe.ts';

/**
 * Takes a yard owner to Stripe's own pages, to set up taking cards or to tell Stripe something more. The first time, it makes
 * the yard's account with Stripe. The address is made afresh each time, works once, and isn't kept.
 */
export default fromApp('connect-onboard', async ({ person, given }) => {
  const yard = await ask<{ problem?: string; name: string; account: string | null }>('card_yard', {
    p_user: person.id,
    p_yard: given.yard ?? '',
  });
  if (yard.problem) return { problem: yard.problem };
  const s = stripe();

  let account = yard.account;
  if (!account) {
    const made = await s.v2.core.accounts.create(
      {
        contact_email: person.email,
        display_name: yard.name,
        // These were settled with Stripe, and can't be changed once an account is made: the yard has its own full Dashboard,
        // pays Stripe's fees itself, and Stripe stands any loss.
        dashboard: 'full',
        defaults: {
          currency: 'gbp',
          locales: ['en-GB'],
          responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' },
        },
        identity: { country: 'gb' },
        configuration: { merchant: { capabilities: { card_payments: { requested: true } } }, customer: {} },
        metadata: { yard_id: given.yard },
      },
      { idempotencyKey: `hoof-account-${given.yard}` },
    );
    account = await ask<string>('card_account_made', { p_yard: given.yard, p_account: made.id });
  }

  const page = (cards: string) => `${appAt(given.app, true)}/yard-settings?tab=Payments&cards=${cards}`;
  const link = await s.v2.core.accountLinks.create(
    {
      account,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          collection_options: { fields: 'eventually_due' },
          return_url: page('back'),
          refresh_url: page('again'),
        },
      },
    },
    { idempotencyKey: crypto.randomUUID() },
  );
  return { url: link.url };
});
