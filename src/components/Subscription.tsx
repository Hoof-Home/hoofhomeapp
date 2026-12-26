import { router } from 'expo-router';
import React, { useState } from 'react';

import {
  LIVERY_FEE,
  LIVERY_FEE_PERCENT_OFF,
  PROMO_CODES,
  REFERRAL_FREE_MONTHS,
  YARD_FEE,
  liveryFeeAfterDiscount,
  yardFeeWith,
} from '@/data/plan';
import { shareText } from '@/data/share';
import { useStore } from '@/data/store';
import { formatDate, money, plural, today } from '@/data/util';
import { space } from '@/theme';

import { CodeCard } from './codes';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Card, Field, IconBadge, ListItem, LongList, Notice, Pill, Section, Small, confirm } from './ui';

/**
 * The yard's Hoof & Home subscription: a one-off fee for the yard, then a set-up fee for each new livery, which the
 * yard passes on to the horse owner on their first invoice. Prices live in src/data/plan.ts.
 */
export function Subscription() {
  const { db, mutate, yards } = useStore();
  const [entering, setEntering] = useState(false);
  const sub = db.yard.subscription;
  const fee = yardFeeWith(sub?.promo);
  const freeYard = fee === 0 && !sub?.paid;
  const freeUntil = sub?.freeUntil && sub.freeUntil >= today() ? sub.freeUntil : undefined;
  const referrals = sub?.referrals ?? [];
  const referredBy = sub?.referredBy
    ? (sub.referredByName ?? yards.find((y) => y.yard.id === sub.referredBy)?.yard.name)
    : undefined;
  const liveries = db.users
    .filter((u) => u.role === 'owner' && u.setupFee)
    .sort((a, b) => b.setupFee!.date.localeCompare(a.setupFee!.date));
  const liveryFee = liveryFeeAfterDiscount();

  const pay = () =>
    confirm(
      `Pay ${money(fee)} to Hoof & Home for ${db.yard.name}? This is a demo: no card is charged.`,
      () => {
        mutate((d) => {
          d.yard.subscription = { ...d.yard.subscription, paid: today(), amount: fee };
        });
        toast('Paid. Thank you');
      },
      `Pay ${money(fee)}`,
    );
  const share = () =>
    void shareText(
      `${db.yard.name} runs on Hoof & Home, the app for livery yards: horses, diaries, requests, lessons and invoices in one place. ` +
        `Sign up your yard and enter our code ${db.yard.referralCode} on the Subscription page.`,
      'Try Hoof & Home',
    );

  return (
    <>
      {freeYard && !liveryFee && (
        <Notice icon="check" tone="moss" title="You’ve nothing to pay" text="Everything in the app is free for now." />
      )}

      <Section title="What it costs">
        <Card style={{ paddingVertical: 4 }}>
          <ListItem
            title="Your yard"
            left={<IconBadge name="home" size={40} />}
            subtitle={
              freeYard
                ? 'No set-up fee and no monthly charge'
                : sub?.paid
                  ? `${money(sub.amount ?? fee)}, paid once on ${formatDate(sub.paid)}. No monthly charge`
                  : `${money(fee)}${fee < YARD_FEE ? ` (was ${money(YARD_FEE)})` : ''}, paid once. No monthly charge`
            }
            note={!freeYard && sub?.promo ? `Code ${sub.promo}: ${PROMO_CODES[sub.promo]?.label ?? 'applied'}` : undefined}
            right={
              freeYard ? (
                <Pill label="Free for now" tone="moss" />
              ) : (
                <Pill label={sub?.paid ? 'Paid' : 'Not paid'} tone={sub?.paid ? 'moss' : 'saddle'} />
              )
            }
          />
          <ListItem
            title="Your staff"
            subtitle="Add as many as you need"
            left={<IconBadge name="users" size={40} />}
            right={<Pill label="Always free" tone="moss" />}
          />
          <ListItem
            last
            title="Each new horse owner"
            left={<IconBadge name="user-plus" size={40} />}
            subtitle={
              liveryFee
                ? `${money(liveryFee)} once, on their first invoice, so it costs your yard nothing`
                : `The ${money(LIVERY_FEE)} set-up fee shows on their first invoice, then comes straight off`
            }
            right={
              LIVERY_FEE_PERCENT_OFF > 0 ? (
                <Pill label={liveryFee ? `${LIVERY_FEE_PERCENT_OFF}% off` : 'Free for now'} tone="moss" />
              ) : undefined
            }
          />
        </Card>
        {!freeYard && !sub?.paid && (
          <Button icon="credit-card" label={`Pay ${money(fee)}`} onPress={pay} style={{ marginTop: space.md }} />
        )}
      </Section>

      <Section title="Know another yard?">
        <CodeCard
          title={`Get ${REFERRAL_FREE_MONTHS} months free`}
          text={`Share your code. Each yard that signs up with it gives you ${REFERRAL_FREE_MONTHS} more months free.`}
          code={db.yard.referralCode ?? '—'}
          send="Share your code"
          onShare={share}
        >
          {freeUntil && (
            <Small style={{ marginTop: space.md, textAlign: 'center' }}>
              You’re free until {formatDate(freeUntil, { year: true, weekday: false })}.
            </Small>
          )}
        </CodeCard>
        {referrals.length > 0 && (
          <Card style={{ paddingVertical: 4, marginBottom: space.lg }}>
            {referrals.map((r, i) => (
              <ListItem
                key={r.yardId}
                last={i === referrals.length - 1}
                title={r.name}
                subtitle={`Joined with your code, ${formatDate(r.date)}`}
                right={<Pill label={`+${REFERRAL_FREE_MONTHS} months`} tone="moss" />}
              />
            ))}
          </Card>
        )}
        <Card style={{ paddingVertical: 4 }}>
          <ListItem
            last
            title="Enter a code"
            subtitle={
              referredBy
                ? `${referredBy} told you about Hoof & Home`
                : freeYard
                  ? 'Did another yard tell you about us? Their code thanks them'
                  : 'A promo code, or the code of the yard that told you about us'
            }
            left={<IconBadge name="tag" tone="oat" size={40} />}
            onPress={() => setEntering(true)}
          />
        </Card>
      </Section>

      {liveries.length > 0 && (
        <Section title="New horse owners" note={`${plural(liveries.length, 'person', 'people')} set up since you joined.`}>
          <LongList
            items={liveries}
            first={6}
            noun="people"
            row={(u, last) => {
              const inv = db.invoices.find((i) => i.id === u.setupFee!.invoiceId);
              return (
                <ListItem
                  last={last}
                  title={u.name}
                  subtitle={`Joined ${formatDate(u.setupFee!.date)}`}
                  right={<Pill label={inv ? `On ${inv.number}` : 'On their next invoice'} tone={inv ? 'moss' : 'oat'} />}
                  onPress={inv ? () => router.push(`/invoice/${inv.id}`) : undefined}
                />
              );
            }}
          />
        </Section>
      )}
      {entering && <EnterCode onClose={() => setEntering(false)} />}
    </>
  );
}

function EnterCode({ onClose }: { onClose: () => void }) {
  const { applyCode } = useStore();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    if (busy || !code.trim()) return;
    setBusy(true);
    const r = await applyCode(code);
    setBusy(false);
    if (!r.done) return setProblem(r.problem ?? 'That code didn’t work. Check it and try again.');
    onClose();
    toast(r.done, { icon: 'gift' });
  };
  return (
    <Sheet
      onClose={onClose}
      title="Enter a code"
      footer={<Button label="Use this code" busy={busy} disabled={!code.trim()} onPress={apply} />}
    >
      <Field
        label="Code"
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        value={code}
        onChangeText={(v) => {
          setCode(v);
          setProblem(undefined);
        }}
        onSubmitEditing={apply}
        placeholder={YARD_FEE ? 'e.g. LAUNCH20 or HH-123456' : 'e.g. HH-123456'}
        problem={problem}
      />
    </Sheet>
  );
}
