import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Empty, ListItem, Pill, Row, Small, confirm } from '@/components/ui';
import { on } from '@/data/features';
import { notifyRequestOutcome, overdueVaccinations } from '@/data/notify';
import { acceptRequest, answerBooster, answerPaymentClaim, answerService, cancelRequest } from '@/data/requests';
import { CancelRequest } from '@/components/CancelRequest';
import { useMe, useStore } from '@/data/store';
import type { CareRequest, DB, Role } from '@/data/types';
import {
  addDays,
  careLabel,
  formatDate,
  horseWhere,
  invoiceOutstanding,
  money,
  personName,
  relativeDay,
  today,
  withQty,
} from '@/data/util';
import { colors, fonts, space } from '@/theme';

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
  return { asks, overdue, services, payments, count: asks.length + overdue.length + services.length + payments.length };
}

/** The full needs-attention list, with Done / Not done on owner requests. */
export function AttentionList({ by = 'horse' }: { by?: 'horse' | 'day' }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const staff = me.role === 'staff';
  const { asks, overdue, services, payments, count } = attentionFor(db, me.role);

  const answer = (r: CareRequest, status: 'Done' | 'Not done') =>
    mutate((d) => {
      const x = d.careRequests.find((y) => y.id === r.id);
      if (!x) return;
      x.status = status;
      x.handledBy = me.id;
      x.handledAt = new Date().toISOString();
      notifyRequestOutcome(d, x);
    });

  if (!count) return <Empty icon="check-circle" text="Nothing needs attention. All clear." />;

  // 'horse': horse by horse, each horse's things in date order, horses in the order of their soonest item.
  // 'day' (the To do view): day by day (overdue first, then today, tomorrow, and on), and within each day horse by horse.
  const entries: { horseId: string; date: string; node: React.ReactNode }[] = [];

  asks.forEach((r) => {
    entries.push({
      horseId: r.horseId,
      date: r.date,
      node: (() => {
        const h = db.horses.find((x) => x.id === r.horseId);
        const o = db.users.find((u) => u.id === r.ownerId);
        const first = o?.name.split(' ')[0] ?? 'the owner';
        return (
          <Card key={r.id} style={{ marginBottom: space.sm }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{relativeDay(r.date)}</Text>
                <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.ink, marginTop: 2 }}>{careLabel(r)}</Text>
                {!!horseWhere(db, r.horseId) && <Small>{horseWhere(db, r.horseId)}</Small>}
                <Small>From {o?.name ?? 'owner'}</Small>
              </View>
              <Pill tone="saddle" label={r.status === 'Sent' ? 'New request' : 'Accepted'} />
            </Row>
            <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
              {r.status === 'Sent' ? (
                <Button small icon="thumbs-up" label="Accept" onPress={() => mutate((d) => acceptRequest(d, r.id, me.id))} />
              ) : (
                <Button small icon="check" label="Done" onPress={() => answer(r, 'Done')} />
              )}
              <Button
                small
                variant="secondary"
                icon="x"
                label="Not done"
                onPress={() => confirm(`Let ${first} know this wasn't done?`, () => answer(r, 'Not done'), 'Not done')}
              />
              <CancelRequest onCancel={(reason) => mutate((d) => cancelRequest(d, r.id, reason, me.id))} />
            </Row>
          </Card>
        );
      })(),
    });
  });

  overdue.forEach(({ horse, v, days }) => {
    entries.push({
      horseId: horse.id,
      date: v.nextDue ?? '',
      node: (() => {
        const owner = db.users.find((u) => u.id === horse.ownerId);
        return (
          <Item
            key={`${horse.id}-${v.id}`}
            title={v.type}
            lines={[
              `Overdue ${-days} day${days === -1 ? '' : 's'} (due ${formatDate(v.nextDue!)})`,
              `${owner?.name.split(' ')[0] ?? 'Owner'} reminded daily`,
            ]}
            pill={<Pill tone="rose" label="Booster" />}
            onOpen={() => router.push(`/horse/${horse.id}`)}
            onDone={() =>
              confirm(
                `Record ${horse.name}'s ${v.type.toLowerCase()} booster as given today?`,
                () => mutate((d) => answerBooster(d, horse.id, v.id, true)),
                'Given today',
              )
            }
            onNotDone={() =>
              confirm(
                `Not done yet? This comes off the list for a week. ${owner?.name.split(' ')[0] ?? 'The owner'} still gets daily reminders.`,
                () => mutate((d) => answerBooster(d, horse.id, v.id, false)),
                'Not done',
              )
            }
          />
        );
      })(),
    });
  });

  services.forEach((r) => {
    entries.push({
      horseId: r.horseId,
      date: r.date,
      node: (() => {
        const s = db.services.find((x) => x.id === r.serviceId);
        const o = db.users.find((u) => u.id === r.ownerId);
        return (
          <Item
            key={r.id}
            onAccept={r.status === 'Requested' ? () => mutate((d) => acceptRequest(d, r.id, me.id)) : undefined}
            title={`${withQty(s?.name ?? '', r.quantity)} · ${relativeDay(r.date)}`}
            lines={[
              `Requested for ${formatDate(r.date)}${r.notes ? ` — ${r.notes}` : ''}`,
              horseWhere(db, r.horseId) ?? '',
              o ? `From ${o.name}` : '',
              s
                ? `${money(s.price * (r.quantity ?? 1))}: goes on ${o?.name.split(' ')[0] ?? 'their'}’s next invoice once accepted or done`
                : '',
            ]}
            pill={<Pill tone="saddle" label={r.status === 'Requested' ? 'Service' : 'Accepted'} />}
            onOpen={() => router.push(`/request?id=${r.id}`)}
            onDone={() => mutate((d) => answerService(d, r.id, true))}
            onNotDone={() =>
              confirm(
                `Let ${o?.name.split(' ')[0] ?? 'the owner'} know this wasn't done? They won't be charged for it.`,
                () => mutate((d) => answerService(d, r.id, false)),
                'Not done',
              )
            }
          >
            <CancelRequest onCancel={(reason) => mutate((d) => cancelRequest(d, r.id, reason, me.id))} />
          </Item>
        );
      })(),
    });
  });

  const now = today();
  const dayOf = (date: string) => (date < now ? '' : date); // '' sorts first: overdue
  const days = [...new Set(entries.map((e) => dayOf(e.date)))].sort();
  const horseName = (id: string) => db.horses.find((h) => h.id === id)?.name ?? 'Horse';
  const dayLabel = (day: string) => (day === '' ? 'Overdue' : relativeDay(day));

  const soonest = new Map<string, string>();
  for (const e of entries) if (!soonest.has(e.horseId) || e.date < soonest.get(e.horseId)!) soonest.set(e.horseId, e.date);
  const byHorse = [...soonest.keys()].sort(
    (a, b) => soonest.get(a)!.localeCompare(soonest.get(b)!) || horseName(a).localeCompare(horseName(b)),
  );
  const horseBlock = (id: string, list: typeof entries) => {
    const mine = list.filter((e) => e.horseId === id).sort((a, b) => a.date.localeCompare(b.date));
    return (
      <View key={id} style={{ marginBottom: space.sm }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.xs }}>
          <Text style={{ fontFamily: fonts.serif, fontSize: 18, color: colors.forest }}>{horseName(id)}</Text>
          {mine.length > 1 && <Small>{mine.length} things</Small>}
        </Row>
        {mine.map((e, i) => (
          <React.Fragment key={i}>{e.node}</React.Fragment>
        ))}
      </View>
    );
  };

  return (
    <>
      {by === 'horse' && byHorse.map((id) => horseBlock(id, entries))}
      {by === 'day' &&
        days.map((day) => {
          const onDay = entries.filter((e) => dayOf(e.date) === day);
          const horseIds = [...new Set(onDay.map((e) => e.horseId))].sort((a, b) => horseName(a).localeCompare(horseName(b)));
          return (
            <View key={day || 'overdue'} style={{ marginBottom: space.md }}>
              <Text
                accessibilityRole="header"
                style={{
                  fontFamily: fonts.sansBold,
                  fontSize: 11,
                  letterSpacing: 1.4,
                  color: day === '' ? colors.rose : colors.saddle,
                  marginBottom: space.sm,
                }}
              >
                {dayLabel(day).toUpperCase()}
              </Text>
              {horseIds.map((id) => horseBlock(id, onDay))}
            </View>
          );
        })}

      {payments.length > 0 && (
        <Text style={{ fontFamily: fonts.serif, fontSize: 18, color: colors.forest, marginBottom: space.xs }}>Payments</Text>
      )}
      {payments.map((inv) => {
        const o = db.users.find((u) => u.id === inv.ownerId);
        const name = o?.name ?? personName(db, inv.ownerId);
        return (
          <Item
            key={inv.id}
            title={`${name} · ${inv.number}`}
            lines={[
              `Says they paid ${money(invoiceOutstanding(db, inv))} by ${inv.paidClaim!.method.toLowerCase()} on ${formatDate(inv.paidClaim!.at)}`,
            ]}
            pill={<Pill tone="moss" label="Payment" />}
            onOpen={() => router.push(`/invoice/${inv.id}`)}
            doneLabel="Received"
            onDone={() => mutate((d) => answerPaymentClaim(d, inv.id, true))}
            onNotDone={() =>
              confirm(
                `Tell ${name.split(' ')[0]} the payment hasn't arrived yet?`,
                () => mutate((d) => answerPaymentClaim(d, inv.id, false)),
                'Not received',
              )
            }
            notDoneLabel="Not received"
          />
        );
      })}
    </>
  );
}

/** One needs-attention item: what it is, a tap to open it, and Done / Not done. */
function Item({
  title,
  lines,
  pill,
  onOpen,
  onDone,
  onNotDone,
  onAccept,
  doneLabel = 'Done',
  notDoneLabel = 'Not done',
  children,
}: {
  title: string;
  lines: string[];
  pill: React.ReactNode;
  onOpen: () => void;
  onDone: () => void;
  onNotDone: () => void;
  /** Shown first, for a new request still to accept. */
  onAccept?: () => void;
  doneLabel?: string;
  notDoneLabel?: string;
  /** More buttons, after Done / Not done. */
  children?: React.ReactNode;
}) {
  return (
    <Card onPress={onOpen} style={{ marginBottom: space.sm }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{title}</Text>
          {lines.filter(Boolean).map((l) => (
            <Small key={l}>{l}</Small>
          ))}
        </View>
        {pill}
      </Row>
      <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
        {onAccept && <Button small icon="thumbs-up" label="Accept" onPress={onAccept} />}
        <Button small variant={onAccept ? 'secondary' : 'primary'} icon="check" label={doneLabel} onPress={onDone} />
        <Button small variant="secondary" icon="x" label={notDoneLabel} onPress={onNotDone} />
        {children}
      </Row>
    </Card>
  );
}
