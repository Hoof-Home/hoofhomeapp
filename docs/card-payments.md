# Card payments: setting them up to try

Horse owners pay a yard's invoices by card, into the yard's own Stripe account (Stripe Connect). Hoof & Home keeps 1%, except from yards that are free for good, which it takes nothing from. Stripe's own fees, refunds and disputes come out of the yard's balance.

This is for trying out with pretend cards. The functions turn away live keys, and only yards that belong to a Hoof & Home admin have it (`hh_cards_open()` in the migration). It's separate from what yards pay Hoof & Home each month, which has its own key in Supabase's Vault: leave that one alone.

Do the parts in order. Keep the keys and secrets out of emails, chats and this repository: each goes straight from Stripe into Supabase.

## 1. Stripe: make a sandbox and copy its key

A sandbox is a pretend copy of Stripe, where no money is real.

1. Sign in at [dashboard.stripe.com](https://dashboard.stripe.com). Check that the name at the top left is **Hoof & Home**, not Inlet.
2. Click that name → **Switch to sandbox** → **Create sandbox**. Call it `Hoof & Home test` and create it. Stay in it for all of parts 1 and 2.
3. Search for **Connect** at the top, open it, and go through its set-up. If it asks for a business name, colour and icon, give them: yards see those.
4. Open [API keys](https://dashboard.stripe.com/apikeys), and reveal the **secret key**. It has to start with `sk_test_`. If it starts with `sk_live_`, this isn't the sandbox.

## 2. Stripe: tell it where to send messages

Your project's ID is in Supabase, under **Project Settings → General**. Both destinations go to this address, with the ID in place of `YOUR-PROJECT`:

```
https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook
```

Open [Webhooks](https://dashboard.stripe.com/webhooks) and click **Create new destination**. Do it twice:

|                  | First: accounts | Second: payments |
| ---------------- | --------------- | ---------------- |
| **Listen to**    | Events on your account | Events on connected accounts |
| **Format, if asked** | Thin        | Snapshot         |
| **API version, if asked** | any    | `2026-12-16.endive` |
| **Events to tick** | `v2.core.account.updated`<br>`v2.core.account[requirements].updated`<br>`v2.core.account[configuration.merchant].capability_status_updated`<br>`v2.core.account[configuration.customer].capability_status_updated` | `payment_intent.succeeded`<br>`payment_intent.payment_failed`<br>`charge.refunded`<br>`charge.dispute.created`<br>`payout.failed` |
| **Kind**         | Webhook endpoint | Webhook endpoint |

Each one then has a **signing secret**, which starts with `whsec_`. They're different, so keep note of which is which.

## 3. Supabase: the database and the secrets

1. In the **SQL Editor**, in a new query, paste in the whole of `supabase/migrations/20270102000000_card_payments.sql` and run it. If it says to run the earlier files first, do that.
2. Open [Edge Functions → Secrets](https://supabase.com/dashboard/project/_/functions/secrets) and add these three. The names have to be exact.

| Name | Value |
| ---- | ----- |
| `STRIPE_SECRET_KEY` | the `sk_test_` key from part 1 |
| `STRIPE_WEBHOOK_SECRET_ACCOUNTS` | the first destination's `whsec_` secret |
| `STRIPE_WEBHOOK_SECRET_PAYMENTS` | the second destination's `whsec_` secret |

If the app isn't at `https://app.hoofandhome.co.uk`, add `APP_URLS` too: its addresses, with commas between them.

## 4. Your computer: put the functions up

This needs [Node.js](https://nodejs.org) and a copy of the code (on GitHub: **Code → Download ZIP**, then unzip it). Open a terminal in that folder. Sign in, which opens the browser:

```bash
npx supabase@latest login
```

Then, with the project's ID in place of `YOUR-PROJECT`:

```bash
npx supabase@latest functions deploy --use-api --project-ref YOUR-PROJECT
```

Supabase's **Edge Functions** page should now list four: `connect-onboard`, `connect-status`, `pay-invoice` and `stripe-webhook`.

## 5. Publish the app

The screens for this have to be in the published app: until then there's no **Card payments** under **Settings → Getting paid**. Only yards owned by an admin will see them. That includes the horse owners at those yards, so try it with a pretend yard and not one that real horse owners use.

## 6. Try it

1. As the yard owner (an admin), open **Settings → Getting paid** and press **Set up card payments**. Stripe's test values for a UK yard: date of birth `1901-01-01`, address line 1 `address_full_match`, sort code `108800`, account number `00012345`.
2. Wait for **On**. Coming back from Stripe isn't enough: it's on once Stripe says the `card_payments` capability is active.
3. As a horse owner at that yard, pay an invoice with `4242 4242 4242 4242`, any date to come and any three numbers. It's marked as paid within seconds.
4. Pay another with `4000 0000 0000 0259`. It goes through, then it's disputed, and the yard owner is told.
5. In the yard's Stripe Dashboard, refund the first. The invoice shows it, and has that much left to pay.
6. Check where the money is: the payment, less Stripe's fee and any 1%, in the yard's balance, and the 1% in Hoof & Home's, under **Connect → Collected fees**. A yard that signed up by 1 January 2027 is free for good, so there's no 1% to see: to check that, use a yard made from 2 January 2027 on, whose owner is an admin too.

To watch the messages arrive on your own computer instead, run the functions there (`npx supabase functions serve --env-file .env`), and use the secret that `stripe listen --print-secret` gives for both of the signing secrets. Then run these two, each in its own window. Stripe's older `--forward-thin-to` and `--thin-events` do the same as the first, but are on their way out.

```bash
stripe listen --all-thin --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
```

```bash
stripe listen --latest --all-snapshot --events-from @accounts --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
```

## Worth knowing

- **Refunds** are made by the yard, in its own Stripe Dashboard. If the yard pays the 1%, Stripe doesn't give it back to the yard with one.
- **Disputes** don't take the payment off the invoice, as the yard may win. How it ends isn't followed: the yard sees that in Stripe.
- **If a message goes wrong**, Stripe is told and sends it again: for up to three days, or three times in a few hours in a sandbox. If one is lost altogether, the payment is found the next time anyone goes to pay that invoice, so nobody pays twice.
- **Nobody can change a card payment in the app**, or invoices would look unpaid. The yard owner can still change every other kind.

## Before real money

These need deciding or doing first. None of it is live, and the app's terms and privacy policy haven't been touched.

1. **Who pays the 1%.** Decided: yards that are free for good don't, and every other yard that takes cards does. The terms also promise that yards which set up their payment by 31 January 2027 won't pay more than £10 a month, so they have to call card payments an optional extra before any of those yards is charged it, with the reasonable notice that the terms promise.
2. **The terms (section 4).** A draft, to be checked: "Card payments are an optional extra. A yard owner may choose to take card payments from horse owners through Stripe. The yard makes its own agreement with Stripe, which charges it a fee. Hoof & Home also takes 1% of each card payment, separate from any monthly price, except from yards that signed up by the end of Friday 1 January 2027, which don't pay us anything for card payments. A yard that doesn't take card payments doesn't pay either fee. The payment is made to the yard, not to us." The promise of no more than £10 a month then needs "apart from the fee for card payments, if the yard chooses to take them". The promise to yards that are free for good stays as it is.
3. **The privacy policy.** It says horse owners' information isn't sent to Stripe, which stops being true. A draft: "Where a yard takes card payments through the app, a horse owner who pays by card enters their details on Stripe's page. We give Stripe the invoice number, the amount and the name of the yard, and keep a reference to the payment."
4. **The code.** `stripe()` in `supabase/functions/_shared/stripe.ts` turns away live keys, the webhook ignores live messages, `hh_cards_open()` lets in only admins' yards, and the app says it's being tried out (`CardPayments.tsx` and `payments.tsx`). Accounts made in the sandbox don't exist outside it, so empty `card_accounts` and `card_payments`.
