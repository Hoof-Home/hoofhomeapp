import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Text } from 'react-native';

import { type Cards, checkCards, setUpCards, useCards } from '@/data/cards';
import { useStore } from '@/data/store';
import { formatDate, money } from '@/data/util';
import { colors, space } from '@/theme';

import { Body, Button, Card, KeyValue, Pill, Row, Section, Small, styles } from './ui';

const DASHBOARD = 'https://dashboard.stripe.com/';

/** How a payment to the yard's bank is going, in Stripe's words and ours. */
const PAYOUTS: Record<string, string> = {
  paid: 'arrived',
  pending: 'on its way, due',
  in_transit: 'on its way, due',
  failed: 'didn’t arrive',
  canceled: 'was cancelled',
};
const payoutWords = ({ amount, status, arrives }: NonNullable<Cards['payout']>) =>
  `${money(amount / 100)} ${PAYOUTS[status] ?? status}${status === 'failed' || status === 'canceled' ? '' : ` ${formatDate(arrives)}`}`;

/**
 * Settings, Getting paid: the yard owner sets up card payments with Stripe, and sees how they stand. `back` is how they got
 * here: from Stripe's page ('back'), or from an address of Stripe's that had run out, so they need another ('again').
 */
export function CardPayments({ back }: { back?: string }) {
  const first = useCards();
  if (!first?.on) return null;
  return <Standing first={first} back={back} />;
}

function Standing({ first, back }: { first: Cards; back?: string }) {
  const { db } = useStore();
  const yard = db.yard.id;
  const [cards, setCards] = useState(first);
  const [checking, setChecking] = useState(!!first.started);
  const [busy, setBusy] = useState(back === 'again');
  const [problem, setProblem] = useState<string>();

  const checked = useCallback(({ problem: no, ...now }: Cards & { problem?: string }) => {
    if (no) setProblem(no);
    else setCards(now);
    setChecking(false);
  }, []);
  const check = useCallback(() => void checkCards(yard).then(checked), [yard, checked]);

  const answered = useCallback((r: { problem?: string }) => {
    // Stripe's page is on its way. If it opens on top of this one, this has to be ready for when it's closed.
    if (!r.problem) return void setTimeout(() => setBusy(false), 5000);
    setBusy(false);
    setProblem(r.problem);
  }, []);
  const go = () => {
    setBusy(true);
    setProblem(undefined);
    void setUpCards(yard).then(answered);
  };

  // Coming back from Stripe's page doesn't say they finished it, so Stripe is always asked.
  useEffect(() => {
    if (back) router.setParams({ cards: undefined });
    if (back === 'again') void setUpCards(yard).then(answered);
    else if (first.started) check();
    // Only when it's opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On a phone Stripe's page opens on top of the app, so closing it brings this back.
  useEffect(() => {
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active' && (cards.started || busy)) check();
    });
    return () => app.remove();
  }, [check, cards.started, busy]);

  const { ready, started, due, balance, payout } = cards;
  const { free } = first; // not something Stripe knows
  const words = ready
    ? 'Your horse owners can pay their invoices by card. Each one’s marked as paid by itself.'
    : !started
      ? 'Your horse owners pay in the app, and each invoice is marked as paid by itself. The money goes into your own Stripe account, then on to your bank.'
      : due
        ? 'Stripe needs a few more details before you can take cards.'
        : 'Stripe is checking your details. You’ll hear when you can take cards.';
  const button = !started ? 'Set up card payments' : due ? (ready ? 'Add your details' : 'Carry on setting up') : undefined;

  return (
    <Section title="Card payments">
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.strong}>Paid by card, in the app</Text>
          {started && !checking && (
            <Pill label={ready ? 'On' : due ? 'Not finished' : 'Being checked'} tone={ready ? 'moss' : 'oat'} />
          )}
        </Row>
        <Body style={{ marginTop: space.sm }}>{checking ? 'Checking with Stripe…' : words}</Body>
        {ready && due && (
          <Small style={{ marginTop: space.sm, color: colors.rose }}>
            Stripe needs a few more details. Add them soon, so that your card payments don’t stop.
          </Small>
        )}
        {ready && balance !== undefined && (
          <>
            <KeyValue label="In your Stripe balance" value={money(balance / 100)} last={!payout} />
            {!!payout && <KeyValue label="Last sent to your bank" value={payoutWords(payout)} last />}
          </>
        )}
        {!!problem && <Small style={{ marginTop: space.md, color: colors.rose }}>{problem}</Small>}
        {!checking && button && (
          <Button icon="credit-card" label={button} busy={busy} onPress={go} style={{ marginTop: space.md }} />
        )}
        {!checking && ready && (
          <Button
            variant="secondary"
            label="Open your Stripe Dashboard"
            onPress={() => void Linking.openURL(DASHBOARD)}
            style={{ marginTop: space.md }}
          />
        )}
        <Small style={{ marginTop: space.md }}>
          {ready
            ? 'Refunds and disputes are dealt with in your Stripe Dashboard, and come out of your balance.'
            : free
              ? 'Hoof & Home takes nothing, as your yard is free for good. Stripe’s own fees come off before the money reaches you.'
              : 'It’s up to you whether you use this. If you do, you pay 1% of each card payment to Hoof & Home, as well as Stripe’s own fees. Both come off before the money reaches you.'}
        </Small>
        <Small style={{ marginTop: space.sm }}>This is being tried out: only pretend cards work, and no money moves.</Small>
      </Card>
    </Section>
  );
}
