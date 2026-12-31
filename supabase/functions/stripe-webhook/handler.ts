import type Stripe from 'stripe';

import { ask } from '../_shared/database.ts';
import { ours, settle } from '../_shared/payments.ts';
import { API_VERSION, report, standing, stripe } from '../_shared/stripe.ts';

/**
 * What Stripe tells us as it happens. There are two kinds, each with a signing secret of its own: "thin" ones about yards'
 * accounts, and full ones about the payments in them.
 *
 * Whatever a message says, Stripe is asked how things are now, so it doesn't matter if they come late, twice or out of order.
 * If something goes wrong Stripe is told so, and sends it again, for up to three days.
 */
export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Not that way', { status: 405 });
  const body = await req.text();
  const signature = req.headers.get('stripe-signature') ?? '';

  // Which kind it says it is only picks the secret it then has to have been signed with.
  let thin: boolean;
  try {
    thin = JSON.parse(body).object === 'v2.core.event';
  } catch {
    return new Response('Not from Stripe', { status: 400 });
  }
  const name = thin ? 'STRIPE_WEBHOOK_SECRET_ACCOUNTS' : 'STRIPE_WEBHOOK_SECRET_PAYMENTS';
  const secret = Deno.env.get(name)?.trim();
  if (!secret) {
    console.error(`${name} isn’t set, so nothing from Stripe can be believed.`);
    return new Response('Not set up', { status: 500 });
  }

  let event: Stripe.Event | Stripe.V2.Core.EventNotification;
  let s: Stripe;
  try {
    s = stripe();
  } catch (e) {
    report('stripe-webhook', e);
    return new Response('Not set up', { status: 500 });
  }
  try {
    event = thin
      ? await s.parseEventNotificationAsync(body, signature, secret)
      : await s.webhooks.constructEventAsync(body, signature, secret);
  } catch {
    return new Response('Not from Stripe', { status: 400 });
  }

  try {
    if (event.livemode || (await ask<boolean>('card_event_seen', { p_event: event.id }))) return new Response('Fine');
    if (thin) await aboutAccount(s, event as Stripe.V2.Core.EventNotification);
    else await aboutMoney(s, event as Stripe.Event);
    // Only once it's all done, so that one that went wrong is dealt with when it comes again.
    await ask('card_event_done', { p_event: event.id, p_type: event.type });
    return new Response('Fine');
  } catch (e) {
    report(`stripe-webhook, ${event.type} ${event.id}`, e);
    return new Response('Try again', { status: 500 });
  }
}

const ABOUT_ACCOUNTS =
  /^v2\.core\.account(\.updated|\[requirements\]\.updated|\[configuration\.\w+\]\.capability_status_updated)$/;

async function aboutAccount(s: Stripe, event: Stripe.V2.Core.EventNotification): Promise<void> {
  const account = (event as { related_object?: { id: string } | null }).related_object?.id;
  if (!ABOUT_ACCOUNTS.test(event.type) || !account) return;
  const { ready, due } = await standing(s, account);
  await ask('card_account_is', { p_account: account, p_ready: ready, p_due: due });
}

async function aboutMoney(s: Stripe, event: Stripe.Event): Promise<void> {
  const account = event.account;
  if (!account) return; // Hoof & Home's own
  if (event.api_version !== API_VERSION) console.error(`This webhook is on ${event.api_version}. Make it again on ${API_VERSION}.`);
  const idOf = (x: string | { id: string } | null) => (typeof x === 'string' ? x : x?.id);

  switch (event.type) {
    case 'payment_intent.succeeded':
      await settle(s, account, event.data.object.id);
      return;

    case 'payment_intent.payment_failed': {
      const id = ours(event.data.object);
      if (!id) return;
      // A card that's turned down can be tried again, or another one, on Stripe's page, which says so. It's only over if they
      // had finished there: some ways of paying take days to fail.
      const { data } = await s.checkout.sessions.list({ payment_intent: event.data.object.id, limit: 1 }, { stripeAccount: account });
      if (data[0]?.status !== 'complete') return;
      const now = await settle(s, account, event.data.object.id);
      if (now.status === 'requires_payment_method' || now.status === 'canceled')
        await ask('card_payment_ended', { p_payment: id, p_failed: true });
      return;
    }

    case 'charge.refunded': {
      const intent = idOf(event.data.object.payment_intent);
      if (intent) await settle(s, account, intent);
      return;
    }

    case 'charge.dispute.created': {
      const d = event.data.object;
      const intent = idOf(d.payment_intent);
      const id = intent && ours(await settle(s, account, intent));
      if (!id) return;
      const by = d.evidence_details?.due_by;
      await ask('card_payment_disputed', {
        p_payment: id,
        p_account: account,
        p_dispute: d.id,
        p_amount: d.amount,
        p_by: by ? new Date(by * 1000).toISOString().slice(0, 10) : null,
      });
      return;
    }

    case 'payout.failed':
      await ask('card_payout_failed', { p_account: account, p_payout: event.data.object.id, p_amount: event.data.object.amount });
      return;
  }
}
