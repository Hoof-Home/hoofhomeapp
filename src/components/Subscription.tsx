import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, Field, Heading, KeyValue, Pill, Row, Section, Small, Spacer, confirm } from '@/components/ui';
import {
  LIVERY_FEE,
  LIVERY_FEE_PERCENT_OFF,
  liveryFeeAfterDiscount,
  PROMO_CODES,
  REFERRAL_FREE_MONTHS,
  YARD_FEE,
  yardFeeWith,
} from '@/data/plan';
import { useStore } from '@/data/store';
import { formatDate, money, today } from '@/data/util';
import { colors, space } from '@/theme';
import { shareText } from '@/data/share';

/**
 * The yard's Hoof & Home subscription: a one-off fee for the yard, then a set-up fee for each new livery, which the
 * yard passes on to the horse owner on their first invoice. Prices live in src/data/plan.ts.
 */
export function Subscription() {
  const { db, mutate, applyCode, yards } = useStore();
  const sub = db.yard.subscription;
  const fee = yardFeeWith(sub?.promo);
  const free = !!sub?.freeUntil && sub.freeUntil >= today();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ problem?: string; done?: string }>({});
  const referredBy = sub?.referredBy
    ? (sub.referredByName ?? yards.find((y) => y.yard.id === sub.referredBy)?.yard.name)
    : undefined;

  const apply = async () => {
    const r = await applyCode(code);
    setResult(r);
    if (r.done) setCode('');
  };

  const share = () => {
    const message =
      `${db.yard.name} runs on Hoof & Home, the app for livery yards: horses, diaries, requests, lessons and invoices in one place. ` +
      `Sign up your yard and enter our code ${db.yard.referralCode} on the Subscription page.`;
    void shareText(message, 'Try Hoof & Home');
  };
  const liveries = db.users
    .filter((u) => u.role === 'owner' && u.setupFee)
    .sort((a, b) => b.setupFee!.date.localeCompare(a.setupFee!.date));
  const charged = liveries.reduce((s, u) => s + u.setupFee!.amount, 0);
  const passedOn = liveries.filter((u) => u.setupFee!.invoiceId);

  const freeYard = fee === 0 && !sub?.paid;
  const pay = () =>
    confirm(
      `Pay ${money(fee)} to Hoof & Home for ${db.yard.name}? This is a demo: no card is charged.`,
      () =>
        mutate((d) => {
          d.yard.subscription = { ...d.yard.subscription, paid: today(), amount: fee };
        }),
      `Pay ${money(fee)}`,
    );

  return (
    <>
      <Small style={{ marginBottom: space.md }}>
        {freeYard
          ? 'Setting up your yard on Hoof & Home is free for now. There'
          : 'Hoof & Home is a one-off payment for your yard, then there'}
        's a small set-up fee for each new livery that joins. You pass the livery fee on: it goes on the horse owner's first
        invoice automatically.
      </Small>

      <Section title="Your yard">
        {freeYard ? (
          <Card tone="moss">
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Heading>Yard set-up</Heading>
                <Body>Free for now. No monthly charge.</Body>
              </View>
              <Pill label="Free" tone="forest" icon="check" />
            </Row>
          </Card>
        ) : (
          <Card tone={sub?.paid ? 'moss' : 'saddle'}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Heading>One-off yard fee</Heading>
                <Body>
                  {fee < YARD_FEE && !sub?.paid ? `${money(fee)} (was ${money(YARD_FEE)})` : money(sub?.amount ?? fee)}, paid
                  once. No monthly charge.
                </Body>
                {!!sub?.promo && (
                  <Small>
                    Promo code {sub.promo}: {PROMO_CODES[sub.promo]?.label ?? 'applied'}
                  </Small>
                )}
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
                <Button icon="credit-card" label={`Pay ${money(fee)}`} onPress={pay} />
              </>
            )}
          </Card>
        )}
      </Section>

      <Section title="Staff">
        <Card tone="moss">
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Heading>Staff accounts are always free</Heading>
              <Body>Add as many staff as your yard needs. There's no charge for them, now or later.</Body>
            </View>
            <Pill label="Free" tone="forest" icon="users" />
          </Row>
        </Card>
      </Section>

      <Section title="Promo code">
        <Field
          label="Promo or referral code"
          hint={
            sub?.paid || freeYard
              ? 'Got a referral code from another yard? Enter it here to thank them.'
              : 'Enter a promo code for money off, or the code of the yard that told you about Hoof & Home.'
          }
          autoCapitalize="characters"
          autoCorrect={false}
          value={code}
          onChangeText={(v) => (setCode(v), setResult({}))}
          placeholder={freeYard ? 'e.g. HH-123456' : 'e.g. LAUNCH20 or HH-123456'}
        />
        <Button variant="secondary" icon="tag" label="Apply code" onPress={apply} disabled={!code.trim()} />
        {!!result.problem && <Small style={{ marginTop: space.sm, color: colors.rose }}>{result.problem}</Small>}
        {!!result.done && <Small style={{ marginTop: space.sm, color: colors.forest }}>{result.done}</Small>}
        {!!referredBy && !result.done && <Small style={{ marginTop: space.sm }}>Referred by {referredBy}.</Small>}
      </Section>

      <Section title="Refer a yard">
        <Card tone="saddle">
          <Heading>Get {REFERRAL_FREE_MONTHS} months free</Heading>
          <Body>
            Share your code with another yard. When they sign up and enter it, you get {REFERRAL_FREE_MONTHS} months free. Refer
            more yards to add more months.
          </Body>
          <Spacer h={space.md} />
          <KeyValue label="Your referral code" value={db.yard.referralCode ?? '—'} />
          <KeyValue label="Yards referred" value={String(sub?.referrals?.length ?? 0)} />
          <KeyValue label="Free until" value={free ? formatDate(sub!.freeUntil!) : 'Not yet'} last />
          <Spacer h={space.md} />
          <Button icon="share-2" label="Share your code" onPress={share} />
        </Card>
        {(sub?.referrals ?? []).map((r) => (
          <Card key={r.yardId} style={{ marginTop: space.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Body style={{ color: colors.ink }}>{r.name}</Body>
                <Small>Joined with your code {formatDate(r.date)}</Small>
              </View>
              <Pill label={`+${REFERRAL_FREE_MONTHS} months`} tone="moss" icon="gift" />
            </Row>
          </Card>
        ))}
      </Section>

      <Section title="New liveries">
        <Card>
          <Heading>{money(LIVERY_FEE)} per new livery</Heading>
          {LIVERY_FEE_PERCENT_OFF > 0 && (
            <Pill
              label={LIVERY_FEE_PERCENT_OFF >= 100 ? '100% off for now' : `${LIVERY_FEE_PERCENT_OFF}% off for now`}
              tone="moss"
              icon="gift"
            />
          )}
          <Body>
            Charged once on each horse owner's first invoice as “Hoof & Home setup”, so it costs your yard nothing.
            {LIVERY_FEE_PERCENT_OFF > 0
              ? ` For now it's ${LIVERY_FEE_PERCENT_OFF}% off, so owners pay ${money(liveryFeeAfterDiscount())}: the invoice shows the fee and the discount.`
              : ''}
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
