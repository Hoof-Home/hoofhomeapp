import Stripe from 'stripe';

/** The version everything here is written for. The webhooks in Stripe have to be made with the same one. */
export const API_VERSION = '2026-12-16.endive';

/**
 * Stripe, as Hoof & Home. Only with a test key: this is for trying out, so a live one is turned away, and no real money can
 * move however it's set up.
 */
export function stripe(): Stripe {
  const key = Deno.env.get('STRIPE_SECRET_KEY')?.trim() ?? '';
  if (!/^[rs]k_test_/.test(key)) throw new Error('STRIPE_SECRET_KEY has to be one of Stripe’s test keys (sk_test_ or rk_test_).');
  const there = Deno.env.get('STRIPE_STAND_IN'); // npm test has a stand-in for Stripe, on this computer
  const local = there && /^http:\/\/127\.0\.0\.1:\d+$/.test(there) ? new URL(there) : undefined;
  return new Stripe(key, {
    apiVersion: API_VERSION,
    httpClient: Stripe.createFetchHttpClient(),
    // No answer, or a busy one, is tried again, waiting longer each time. That's safe, as everything made has a key of its own.
    maxNetworkRetries: 2,
    timeout: 8000,
    ...(local && { host: local.hostname, port: local.port, protocol: 'http' as const }),
  });
}

/** What Stripe said was wrong, for the logs. Something wrong with what it was asked is a mistake in this code. */
export function report(where: string, e: unknown): void {
  if (e instanceof Stripe.errors.StripeInvalidRequestError)
    console.error(`BUG in ${where}: ${e.message}`, { code: e.code, param: e.param, request: e.requestId });
  else if (e instanceof Stripe.errors.StripeError) console.error(`${where}: ${e.type} ${e.message}`, { request: e.requestId });
  else console.error(`${where}:`, e);
}

/** How an account stands, by its card_payments capability and what Stripe is waiting to be told. Nothing else counts. */
export async function standing(s: Stripe, account: string): Promise<{ ready: boolean; due: boolean }> {
  const a = await s.v2.core.accounts.retrieve(account, { include: ['configuration.merchant', 'requirements'] });
  return {
    ready: a.configuration?.merchant?.capabilities?.card_payments?.status === 'active',
    due: (a.requirements?.entries ?? []).some(
      (r) => r.awaiting_action_from === 'user' && ['currently_due', 'past_due'].includes(r.minimum_deadline.status),
    ),
  };
}
