import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { Body, Button, Card, Heading, KeyValue, Pill, Row, Section, Small, Spacer, confirm } from '@/components/ui';
import { LIVERY_FEE, YARD_FEE } from '@/data/plan';
import { useStore } from '@/data/store';
import { formatDate, money, today } from '@/data/util';
import { colors, space } from '@/theme';

/**
 * The yard's Hoof & Home subscription: a one-off fee for the yard, then a set-up fee for each new livery, which the
 * yard passes on to the horse owner on their first invoice. Prices live in src/data/plan.ts.
 */
export function Subscription() {
  const { db, mutate } = useStore();
  const sub = db.yard.subscription;
  const liveries = db.users
    .filter((u) => u.role === 'owner' && u.setupFee)
    .sort((a, b) => b.setupFee!.date.localeCompare(a.setupFee!.date));
  const charged = liveries.reduce((s, u) => s + u.setupFee!.amount, 0);
  const passedOn = liveries.filter((u) => u.setupFee!.invoiceId);

  const pay = () =>
    confirm(
      `Pay ${money(YARD_FEE)} to Hoof & Home for ${db.yard.name}? This is a demo: no card is charged.`,
      () =>
        mutate((d) => {
          d.yard.subscription = { paid: today(), amount: YARD_FEE };
        }),
      `Pay ${money(YARD_FEE)}`,
    );

  return (
    <>
      <Small style={{ marginBottom: space.md }}>
        Hoof & Home is a one-off payment for your yard, then a small set-up fee for each new livery that joins. You pass the
        livery fee on: it goes on the horse owner's first invoice automatically.
      </Small>

      <Section title="Your yard">
        <Card tone={sub?.paid ? 'moss' : 'saddle'}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Heading>One-off yard fee</Heading>
              <Body>{money(sub?.amount ?? YARD_FEE)}, paid once. No monthly charge.</Body>
            </View>
            <Pill
              label={sub?.paid ? 'Paid' : 'Not paid'}
              tone={sub?.paid ? 'forest' : 'saddle'}
              icon={sub?.paid ? 'check' : 'clock'}
            />
          </Row>
          {sub?.paid ? (
            <Small style={{ marginTop: space.sm }}>Paid on {formatDate(sub.paid)}. Thank you!</Small>
          ) : (
            <>
              <Spacer h={space.md} />
              <Button icon="credit-card" label={`Pay ${money(YARD_FEE)}`} onPress={pay} />
            </>
          )}
        </Card>
      </Section>

      <Section title="New liveries">
        <Card>
          <Heading>{money(LIVERY_FEE)} per new livery</Heading>
          <Body>
            Charged once when a horse owner joins your yard. It's added to their first invoice as “Hoof & Home set-up fee”, so it
            costs your yard nothing.
          </Body>
          <Spacer h={space.md} />
          <KeyValue label="New liveries" value={String(liveries.length)} />
          <KeyValue label="Set-up fees" value={money(charged)} />
          <KeyValue label="Passed on to owners" value={`${passedOn.length} of ${liveries.length}`} last />
        </Card>
        {liveries.length === 0 ? (
          <Small style={{ marginTop: space.sm }}>No new liveries yet. Horse owners already at your yard are free.</Small>
        ) : (
          liveries.map((u) => {
            const inv = db.invoices.find((i) => i.id === u.setupFee!.invoiceId);
            return (
              <Card
                key={u.id}
                style={{ marginTop: space.sm }}
                onPress={inv ? () => router.push(`/invoice/${inv.id}`) : undefined}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Body style={{ color: colors.ink }}>{u.name}</Body>
                    <Small>
                      Joined {formatDate(u.setupFee!.date)} · {money(u.setupFee!.amount)}
                    </Small>
                  </View>
                  <Pill
                    label={inv ? `On ${inv.number}` : 'Next invoice'}
                    tone={inv ? 'moss' : 'oat'}
                    icon={inv ? 'file-text' : 'clock'}
                  />
                </Row>
              </Card>
            );
          })
        )}
      </Section>
    </>
  );
}
