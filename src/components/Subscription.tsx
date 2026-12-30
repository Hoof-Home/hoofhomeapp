import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';

import { SHARE_LINE, shareEach, sharers } from '@/data/billing';
import { on } from '@/data/features';
import {
  PRICE_FROM_WORDS,
  REFERRAL_FREE_MONTHS,
  SHOWS_PRICE,
  SIZE_WORDS,
  type Standing,
  dayWords,
  paysFor,
  perMonth,
  priceOf,
  standing,
} from '@/data/plan';
import { shareText } from '@/data/share';
import { useStore } from '@/data/store';
import type { DB } from '@/data/types';
import { formatDate, money, plural, today } from '@/data/util';
import { colors, space } from '@/theme';

import { CodeCard } from './codes';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Body, Button, Card, Field, Figure, IconBadge, ListItem, Notice, Pill, Row, Section, Small, Toggle, confirm } from './ui';

/** What the yard pays Hoof & Home, passing that on, and telling other yards about us. The price is in src/data/plan.ts. */
export function Subscription({ justPaid }: { justPaid: boolean }) {
  return (
    <>
      <Plan justPaid={justPaid} />
      <PassItOn />
      <TellAYard />
    </>
  );
}

/* ---------- What it costs, and how the payments are going ---------- */

/** "1 Apr 2027". */
const day = (iso: string) => formatDate(iso, { weekday: false, year: true });

const PILLS: Record<Standing, { label: string; tone: 'moss' | 'saddle' | 'oat' | 'rose' }> = {
  always: { label: 'Free for good', tone: 'moss' },
  free: { label: 'Free for now', tone: 'moss' },
  due: { label: 'Not set up', tone: 'saddle' },
  waiting: { label: 'Opening soon', tone: 'oat' },
  paying: { label: 'Paying', tone: 'moss' },
  late: { label: 'Payment failed', tone: 'rose' },
  ending: { label: 'Stopping', tone: 'saddle' },
  ended: { label: 'Stopped', tone: 'oat' },
};

type Words = { text: string; button?: string; does?: 'pay' | 'manage'; hint?: string; quiet?: boolean };

/** What the page says about the yard's payments, and the button that goes with it. */
function wordsFor(db: DB): Words {
  const { yard } = db;
  const next = yard.plan?.next ?? '';
  const p = priceOf(db);
  const changes = p.bySize
    ? 'If your number of horses changes, so does your next payment. You’ll hear at least a week before it goes up.'
    : undefined;
  switch (standing(yard)) {
    case 'always':
      return {
        text: `Your yard was here before ${PRICE_FROM_WORDS} 2027, so it never pays. Neither do your staff or horse owners.`,
      };
    case 'free':
      return {
        text: `You’ve earned free months, so there’s nothing to pay until ${day(yard.subscription?.freeUntil ?? '')}.`,
        ...(yard.plan?.on
          ? {
              button: 'Set up payment',
              does: 'pay',
              hint: p.keepBy
                ? `Do it by ${dayWords(p.keepBy)} and ${perMonth(p.price)} is your price for good. Nothing is taken before you’ve used your free months.`
                : 'If you do it now, nothing is taken before then.',
              quiet: true,
            }
          : null),
      };
    case 'due':
      return {
        text: `Pay by card: ${money(p.price)} today, then the same each month. ${p.keepBy ? `Do it by ${dayWords(p.keepBy)} and that’s your price for good. ` : ''}You can stop at any time.`,
        button: 'Set up payment',
        does: 'pay',
        hint: changes,
      };
    case 'waiting':
      return { text: 'Payments aren’t open yet, so there’s nothing to do. You’ll be told when they are.' };
    case 'paying':
      return {
        text:
          `${yard.plan?.since ? 'Your next payment is' : 'This month is free. The next one starts'} on ${day(next)}.` +
          (p.next === undefined
            ? ''
            : ` It ${p.next > p.price ? 'goes up' : 'goes down'} to ${perMonth(p.next)} then${p.bySize ? `, as you have ${plural(db.horses.length, 'horse')} in the app` : ''}.`),
        button: 'Manage payment',
        does: 'manage',
        hint: 'Change your card, see your receipts, or stop.',
        quiet: true,
      };
    case 'late':
      return {
        text: 'Your last payment didn’t go through. Check your card, or use another one.',
        button: 'Put it right',
        does: 'manage',
      };
    case 'ending':
      return {
        text: `You’ve stopped your payments, so they end on ${day(next)}. Changed your mind?`,
        button: 'Keep going',
        does: 'manage',
        quiet: true,
      };
    case 'ended':
      return {
        text: `Your payments stopped${next ? ` on ${day(next)}` : ''}. You can start again whenever you like.`,
        button: 'Start again',
        does: 'pay',
        hint: changes,
      };
  }
}

function Plan({ justPaid }: { justPaid: boolean }) {
  const { db, backend, checkPlan, openPlan } = useStore();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const now = standing(db.yard);
  const always = now === 'always';
  const settled = now === 'paying' || now === 'ending';
  const price = priceOf(db);

  // Something may have changed at Stripe since this was last open.
  useEffect(() => {
    let here = true;
    void checkPlan(true).then(() => here && setChecked(true));
    return () => {
      here = false;
    };
  }, [checkPlan]);

  // Back from paying. The address is tidied up, so opening the page again doesn't say thank you again.
  useEffect(() => {
    if (!justPaid || !checked || !settled) return;
    toast('All set up. Thank you');
    router.setParams({ paid: undefined });
  }, [justPaid, checked, settled]);

  // Pressing Back on Stripe's page brings this one back just as it was left, with its button still busy.
  useEffect(() => {
    if (!SHOWS_PRICE) return;
    const back = () => setBusy(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  const go = async (what: 'pay' | 'manage') => {
    setBusy(true);
    setProblem(undefined);
    const r = await openPlan(what);
    // Stripe's page is on its way. If it opens on top of this one, this has to be ready for when it's closed.
    if (r.leaving) return void setTimeout(() => setBusy(false), 5000);
    setBusy(false);
    setProblem(r.problem);
    if (r.done) toast(r.done);
  };
  const press = (what: 'pay' | 'manage') =>
    backend === 'demo' && what === 'pay'
      ? confirm('Set up your payment? This is a sample, so no card is charged.', () => void go(what), 'Set up')
      : void go(what);

  // Someone who has just paid shouldn't be asked to pay while we find out that they have.
  const checking = justPaid && !checked;
  const words: Words = checking
    ? { text: 'Checking your payment…' }
    : SHOWS_PRICE
      ? wordsFor(db)
      : {
          text: always
            ? 'There’s nothing to pay.'
            : now === 'free'
              ? 'There’s nothing to pay just now.'
              : 'You can’t change this in the app.',
        };

  return (
    <>
      {justPaid && checked && !settled && (
        <Notice
          icon="clock"
          title="We haven’t heard about your payment yet"
          text="If you’ve just paid, this catches up by itself in a few minutes. You won’t be charged twice."
        />
      )}
      <Card style={{ marginBottom: 28 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Figure size={26}>{SHOWS_PRICE && !always ? perMonth(price.price) : 'Your plan'}</Figure>
          {!checking && <Pill {...PILLS[now === 'paying' && !db.yard.plan?.since ? 'free' : now]} />}
        </Row>
        {SHOWS_PRICE && !always && (
          <Small style={{ marginTop: 2 }}>
            {price.bySize
              ? `${SIZE_WORDS}. You have ${db.horses.length || 'none'} in the app.`
              : `One price for your whole yard, however many horses and people${price.kept ? ', for as long as you’re with us' : ''}.`}
          </Small>
        )}
        <Body style={{ marginTop: space.md }}>{words.text}</Body>
        {!!problem && <Small style={{ marginTop: space.md, color: colors.rose }}>{problem}</Small>}
        {words.button && words.does && (
          <Button
            icon={words.does === 'pay' ? 'credit-card' : undefined}
            variant={words.quiet ? 'secondary' : 'primary'}
            label={words.button}
            busy={busy}
            onPress={() => press(words.does!)}
            style={{ marginTop: space.md }}
          />
        )}
        {!!words.hint && <Small style={{ marginTop: space.sm, textAlign: 'center' }}>{words.hint}</Small>}
      </Card>
    </>
  );
}

/* ---------- Sharing it between the horse owners ---------- */

function PassItOn() {
  const { db, mutate } = useStore();
  if (!on(db, 'billing') || standing(db.yard) === 'always') return null; // there's nothing to share
  const owners = sharers(db).length;
  const month = today().slice(0, 7);
  const started = paysFor(db.yard, month);
  return (
    <Section title="Pass it on">
      <Card style={{ paddingBottom: 4 }}>
        <Toggle
          label="Share it between your horse owners"
          hint={
            owners
              ? `${money(shareEach(db, month))} each a month, for the ${plural(owners, 'owner')} with horses here`
              : 'An equal share each a month, once you have horse owners here'
          }
          value={!!db.yard.shareFee}
          onChange={(v) =>
            mutate((d) => {
              d.yard.shareFee = v || undefined;
            })
          }
        />
      </Card>
      <Small style={{ marginTop: space.sm }}>
        {`It goes on their invoice with that month’s livery, as “${SHARE_LINE}”${started ? '' : ', once your own payments have started'}. You can take it off any invoice.`}
      </Small>
    </Section>
  );
}

/* ---------- Telling another yard ---------- */

function TellAYard() {
  const { db, yards } = useStore();
  const [entering, setEntering] = useState(false);
  const sub = db.yard.subscription;
  const always = standing(db.yard) === 'always';
  const referrals = sub?.referrals ?? [];
  const referredBy = sub?.referredBy
    ? (sub.referredByName ?? yards.find((y) => y.yard.id === sub.referredBy)?.yard.name)
    : undefined;
  const share = () =>
    void shareText(
      `${db.yard.name} runs on Hoof & Home, the app for livery yards: horses, diaries, requests, lessons and invoices in one place. ` +
        `Sign up your yard, then enter our code ${db.yard.referralCode} in Yard settings, under Subscription.`,
      'Try Hoof & Home',
    );
  return (
    <Section title="Know another yard?">
      <CodeCard
        title={always ? 'Tell them about us' : `Get ${REFERRAL_FREE_MONTHS} months free`}
        text={
          always
            ? 'Your yard is free already, so all it earns you is our thanks. The code tells us who to thank.'
            : `Share your code. When a yard that uses it makes its first payment, your next ${REFERRAL_FREE_MONTHS} months are free.`
        }
        code={db.yard.referralCode ?? '—'}
        send="Share your code"
        onShare={share}
      />
      {referrals.length > 0 && (
        <Card style={{ paddingVertical: 4, marginBottom: space.lg }}>
          {referrals.map((r, i) => (
            <ListItem
              key={r.yardId}
              last={i === referrals.length - 1}
              title={r.name}
              subtitle={`Used your code, ${formatDate(r.date)}`}
              right={
                always ? undefined : r.waiting ? (
                  <Pill label="Not paying yet" tone="oat" />
                ) : (
                  <Pill label={`+${REFERRAL_FREE_MONTHS} months`} tone="moss" />
                )
              }
            />
          ))}
        </Card>
      )}
      <Card style={{ paddingVertical: 4 }}>
        <ListItem
          last
          title="Enter a code"
          subtitle={
            referredBy ? `${referredBy} told you about Hoof & Home` : 'Did another yard tell you about us? Their code thanks them'
          }
          left={<IconBadge name="tag" tone="oat" size={40} />}
          onPress={() => setEntering(true)}
        />
      </Card>
      {entering && <EnterCode onClose={() => setEntering(false)} />}
    </Section>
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
        placeholder="e.g. HH-123456"
        problem={problem}
      />
    </Sheet>
  );
}
