import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { on } from '@/data/features';
import { overdueVaccinations } from '@/data/notify';
import { SHOWS_PRICE, dayWords, perMonth, priceOf, standing } from '@/data/plan';
import { answerBooster, answerPaymentClaim, requestsById } from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import type { DB, Invoice, Role } from '@/data/types';
import { addDays, formatDate, invoiceOutstanding, money, personName, relativeDay, today } from '@/data/util';
import { colors, space } from '@/theme';

import { type Press, eased } from './press';
import { HorseJobs, RequestRow } from './requests';
import { toast } from './Toast';
import { Button, Card, Empty, Heading, Notice, Pill, Row, Section, Small, Strong, confirm } from './ui';

/** Everything waiting on the yard: owner requests, overdue vaccinations, service requests and payments to confirm. */
export function attentionFor(db: DB, role: Role) {
  const t = today();
  const staff = role === 'staff';
  const asks = (on(db, 'requests') ? db.careRequests : [])
    .filter((r) => (r.status === 'Sent' || r.status === 'Accepted') && r.date <= addDays(t, 1))
    .sort((a, b) => (a.date + a.at < b.date + b.at ? -1 : 1));
  const overdue =
    !staff && on(db, 'vaccineReminders')
      ? overdueVaccinations(db, t).filter(({ v }) => !v.snoozedUntil || v.snoozedUntil <= t)
      : [];
  // Extra services: new ones to accept, and accepted ones from tomorrow back, until they're ticked done.
  const services = on(db, 'services')
    ? db.serviceRequests.filter((r) => r.status === 'Requested' || (r.status === 'Confirmed' && r.date <= addDays(t, 1)))
    : [];
  const payments = !staff && on(db, 'billing') ? db.invoices.filter((i) => i.paidClaim && invoiceOutstanding(db, i) > 0.005) : [];
  const plan = role === 'yard' && planWaiting(db);
  const jobs = asks.length + overdue.length + services.length + payments.length;
  return { asks, overdue, services, payments, plan, jobs, count: jobs + (plan ? 1 : 0) };
}

/** What the yard's own payment to Hoof & Home needs, if anything. */
function planWaiting(db: DB): 'due' | 'late' | 'ended' | undefined {
  if (!SHOWS_PRICE || db.yard.setupDone === false || db.yard.closing) return undefined;
  const now = standing(db.yard);
  return now === 'due' || now === 'late' || now === 'ended' ? now : undefined;
}

/** What the count is made of: "3 new requests · 2 to do · 1 booster overdue". */
export function attentionSummary(db: DB, role: Role): string {
  const { asks, overdue, services, payments, plan } = attentionFor(db, role);
  const fresh = asks.filter((r) => r.status === 'Sent').length + services.filter((r) => r.status === 'Requested').length;
  const accepted = asks.length + services.length - fresh;
  return [
    fresh && `${fresh} new request${fresh === 1 ? '' : 's'}`,
    accepted && `${accepted} to do`,
    overdue.length && `${overdue.length} booster${overdue.length === 1 ? '' : 's'} overdue`,
    payments.length && `${payments.length} payment${payments.length === 1 ? '' : 's'} to check`,
    plan && 'your subscription',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** How many cards the list comes to: one for each horse with something waiting, and one for each payment to check. */
export function waitingCards(db: DB, role: Role): number {
  const { asks, services, overdue, payments } = attentionFor(db, role);
  return new Set([...asks, ...services].map((r) => r.horseId).concat(overdue.map((o) => o.horse.id))).size + payments.length;
}

/** Everything waiting on the yard, with its answers beside it. `first` shows only the most pressing few, for Today. */
export function AttentionList({ by = 'horse', first }: { by?: 'horse' | 'day'; first?: number }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const { asks, overdue, services, payments: toCheck, plan, count } = attentionFor(db, me.role);

  if (!count) return <Empty icon="check-circle" title="All clear" text="Nothing needs attention right now." />;

  // 'horse': horse by horse, each horse's things in date order, horses in the order of their soonest item.
  // 'day' (the To do view): day by day (overdue first, then today, tomorrow, and on), and within each day horse by horse.
  type Entry = { key: string; horseId: string; date: string; node: (day: boolean) => React.ReactNode };
  const entries: Entry[] = [
    ...requestsById(
      db,
      [...asks, ...services].map((r) => r.id),
    ).map((item) => ({
      key: item.id,
      horseId: item.horseId,
      date: item.date,
      node: (day: boolean) => <RequestRow item={item} showDay={day || item.date < today()} showPrice={me.role === 'yard'} />,
    })),
    ...overdue.map(({ horse, v, days }) => {
      const first = db.users.find((u) => u.id === horse.ownerId)?.name.split(' ')[0] ?? 'The owner';
      return {
        key: `${horse.id}-${v.id}`,
        horseId: horse.id,
        date: v.nextDue ?? '',
        node: () => (
          <Job
            title={`${v.type} booster`}
            text={`Was due ${formatDate(v.nextDue!)}, ${-days} day${days === -1 ? '' : 's'} ago. ${first} is reminded daily.`}
            pill={<Pill tone="rose" label="Overdue" />}
            onOpen={() => router.push(`/horse/${horse.id}`)}
            yes="Given today"
            onYes={() =>
              confirm(
                `Record ${horse.name}’s ${v.type.toLowerCase()} booster as given today?`,
                () => {
                  mutate((d) => answerBooster(d, horse.id, v.id, true));
                  toast(`Recorded for ${horse.name}`);
                },
                'Given today',
              )
            }
            no="Not yet"
            onNo={() =>
              confirm(
                `Not done yet? This comes off the list for a week. ${first} still gets daily reminders.`,
                () => {
                  mutate((d) => answerBooster(d, horse.id, v.id, false));
                  toast('Back on the list in a week');
                },
                'Not yet',
              )
            }
          />
        ),
      };
    }),
  ];

  const now = today();
  const dayOf = (date: string) => (date < now ? '' : date); // '' sorts first: overdue
  const days = [...new Set(entries.map((e) => dayOf(e.date)))].sort();
  const horseName = (id: string) => db.horses.find((h) => h.id === id)?.name ?? 'Horse';

  const soonest = new Map<string, string>();
  for (const e of entries) if (!soonest.has(e.horseId) || e.date < soonest.get(e.horseId)!) soonest.set(e.horseId, e.date);
  const byHorse = [...soonest.keys()]
    .sort((a, b) => soonest.get(a)!.localeCompare(soonest.get(b)!) || horseName(a).localeCompare(horseName(b)))
    .slice(0, first);
  const payments = first === undefined ? toCheck : toCheck.slice(0, Math.max(0, first - byHorse.length));
  const horseBlock = (id: string, list: Entry[], showDay: boolean) => (
    <HorseJobs key={id} db={db} horseId={id}>
      {list
        .filter((e) => e.horseId === id)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((e) => (
          <React.Fragment key={e.key}>{e.node(showDay)}</React.Fragment>
        ))}
    </HorseJobs>
  );

  return (
    <>
      {plan && (
        <Notice
          icon="receipt"
          tone={plan === 'late' ? 'rose' : 'saddle'}
          {...planWords(plan, db)}
          onPress={() => router.push('/yard-settings?tab=Subscription')}
        />
      )}
      {by === 'horse' && byHorse.map((id) => horseBlock(id, entries, true))}
      {by === 'day' &&
        days.map((day) => {
          const onDay = entries.filter((e) => dayOf(e.date) === day);
          const horseIds = [...new Set(onDay.map((e) => e.horseId))].sort((a, b) => horseName(a).localeCompare(horseName(b)));
          return (
            <View key={day || 'overdue'} style={{ marginBottom: space.md }}>
              <Row gap={8} style={{ marginBottom: 10, alignItems: 'baseline' }}>
                <Heading style={{ color: day === '' ? colors.rose : colors.ink }}>
                  {day === '' ? 'Overdue' : relativeDay(day)}
                </Heading>
                {day !== '' && relativeDay(day) !== formatDate(day) && <Small>{formatDate(day)}</Small>}
              </Row>
              {horseIds.map((id) => horseBlock(id, onDay, false))}
            </View>
          );
        })}

      {payments.length > 0 && (
        <Section title="Payments to check" note="They’ve said they’ve paid. Has it arrived?" style={{ marginTop: space.md }}>
          {payments.map((inv) => (
            <PaymentToCheck key={inv.id} inv={inv} onOpen={() => router.push(`/invoice/${inv.id}`)} />
          ))}
        </Section>
      )}
    </>
  );
}

function planWords(plan: 'due' | 'late' | 'ended', db: DB) {
  if (plan === 'late')
    return {
      title: 'Your Hoof & Home payment didn’t go through',
      text: 'Check your card, or use another one',
      action: 'Put it right',
    };
  const { price, keepBy } = priceOf(db);
  const cost = `${perMonth(price)} for your whole yard`;
  return plan === 'due'
    ? {
        title: 'Set up your Hoof & Home payment',
        text: keepBy ? `${cost}, and yours for good if you do it by ${dayWords(keepBy)}` : cost,
        action: 'Set it up',
      }
    : { title: 'Your Hoof & Home payments have stopped', text: `Start them again: ${cost}`, action: 'Start again' };
}

/** An owner says they've paid. Has it arrived? Also at the top of the invoice itself, where there's nothing to open. */
export function PaymentToCheck({ inv, onOpen }: { inv: Invoice; onOpen?: () => void }) {
  const { db, mutate } = useStore();
  if (!inv.paidClaim) return null;
  const name = personName(db, inv.ownerId);
  const first = name.split(' ')[0];
  const amount = money(invoiceOutstanding(db, inv));
  const how = `by ${inv.paidClaim.method.toLowerCase()} on ${formatDate(inv.paidClaim.at)}`;
  return (
    <Card style={{ marginBottom: space.md }}>
      <Job
        title={onOpen ? `${name} · ${amount}` : `${first} says it’s paid`}
        text={onOpen ? `${inv.number} · ${how}` : `${amount} ${how}. Has it arrived?`}
        onOpen={onOpen}
        yes="It’s arrived"
        onYes={() => {
          mutate((d) => answerPaymentClaim(d, inv.id, true));
          toast(`${amount} recorded for ${first}`);
        }}
        no="Not yet"
        onNo={() =>
          confirm(
            `Tell ${first} the payment hasn’t arrived yet?`,
            () => {
              mutate((d) => answerPaymentClaim(d, inv.id, false));
              toast(`${first} has been told`);
            },
            'Tell them',
          )
        }
      />
    </Card>
  );
}

/** Something else to answer: what it is (tap to open it) and two buttons. */
function Job({
  title,
  text,
  pill,
  onOpen,
  yes,
  onYes,
  no,
  onNo,
}: {
  title: string;
  text: string;
  pill?: React.ReactNode;
  onOpen?: () => void;
  yes: string;
  onYes: () => void;
  no: string;
  onNo: () => void;
}) {
  const fill = { flex: 1, paddingHorizontal: space.sm };
  return (
    <View>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'link' : undefined}
        style={({ pressed, hovered }: Press) => [eased, !!onOpen && (pressed || hovered) && { opacity: 0.7 }]}
      >
        <Row style={{ alignItems: 'flex-start' }} gap={space.md}>
          <View style={{ flex: 1 }}>
            <Strong>{title}</Strong>
            <Small>{text}</Small>
          </View>
          {pill}
        </Row>
      </Pressable>
      <Row style={{ marginTop: 10 }}>
        <Button small icon="check" label={yes} onPress={onYes} style={fill} />
        <Button small variant="secondary" label={no} onPress={onNo} style={fill} />
      </Row>
    </View>
  );
}
