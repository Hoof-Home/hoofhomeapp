import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Amount, type Part, PartMonth, partWords } from '@/components/invoices';
import { type Press, eased } from '@/components/press';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  DateField,
  Empty,
  Figure,
  Icon,
  IconBadge,
  LinkText,
  ListItem,
  Notice,
  Row,
  Screen,
  Section,
  Segmented,
  Small,
  Tick,
  Title,
  Toggle,
  confirm,
  styles,
} from '@/components/ui';
import { useWide } from '@/components/useWide';
import {
  billedFor,
  daysInMonth,
  lastMonth,
  liveryBilled,
  monthName,
  monthOf,
  nextMonth,
  planRun,
  runInvoices,
} from '@/data/billing';
import { useCards } from '@/data/cards';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import { addDays, money, plural, today } from '@/data/util';
import { colors, space, tabular } from '@/theme';

/** Every horse owner's invoice for a month in one go. */
function InvoiceRun() {
  const { db, mutate } = useStore();
  const me = useMe();
  const wide = useWide();
  const t = today();
  const thisMonth = monthOf(t);
  const months = [lastMonth(thisMonth), thisMonth, nextMonth(thisMonth)];
  const owners = db.users.filter((u) => u.role === 'owner');
  const liveries = db.horses.filter((h) => owners.some((o) => o.id === h.ownerId));
  // Opens on this month, or on the next one when this one's all been billed and is in its last ten days. Any sooner, and
  // somebody looking back in to see that January's have gone would find February's ready to send.
  const nearlyOver = daysInMonth(thisMonth) - Number(t.slice(8)) <= 10;
  const [month, setMonth] = useState(() =>
    nearlyOver &&
    liveries.length &&
    liveries.every((h) => billedFor(db, thisMonth).has(h.ownerId) || liveryBilled(db, h, thisMonth))
      ? months[2]
      : thisMonth,
  );
  const [issued, setIssued] = useState(t);
  const [dueDate, setDueDate] = useState<string>();
  const due = dueDate ?? addDays(issued, db.yard.autoInvoice?.dueDays ?? 14);
  const [extras, setExtras] = useState(true);
  const [skip, setSkip] = useState<string[]>([]);
  const [parts, setParts] = useState<Record<string, Part>>({});
  const [partFor, setPartFor] = useState<string>();
  const [open, setOpen] = useState<string[]>([]);
  const [done, setDone] = useState<{ n: number; total: number; sent: boolean }>();

  const options = {
    month,
    issued,
    due,
    extras,
    days: Object.fromEntries(Object.entries(parts).map(([id, p]) => [id, p.days])),
    daily: Object.fromEntries(Object.entries(parts).flatMap(([id, p]) => (p.daily ? [[id, p.daily]] : []))),
  };
  const plan = planRun(db, { ...options, send: true });
  const chosen = plan.filter((p) => !skip.includes(p.owner.id));
  const total = chosen.reduce((s, p) => s + p.total, 0);
  const already = billedFor(db, month);
  const billed = owners.filter(
    (o) =>
      !plan.some((p) => p.owner.id === o.id) &&
      (already.has(o.id) || db.horses.some((h) => h.ownerId === o.id && liveryBilled(db, h, month))),
  );
  // Left off altogether, with nothing else to put on an invoice, so their owner isn't in the list above.
  const leftOff = liveries.filter((h) => parts[h.id]?.days === 0 && !plan.some((p) => p.owner.id === h.ownerId));
  const name = monthName(month).split(' ')[0];
  const pay = db.yard.payment;
  const cards = useCards();

  const make = (send: boolean) => {
    const ownerIds = chosen.map((p) => p.owner.id);
    mutate((d) => void runInvoices(d, { ...options, send, ownerIds }, me.id));
    setDone({ n: chosen.length, total, sent: send });
    setParts({});
    setSkip([]);
  };

  if (done)
    return (
      <>
        <Stack.Screen options={{ title: 'Invoice everyone' }} />
        <Screen>
          <View style={{ alignItems: 'center', paddingTop: 44, gap: space.md }}>
            <IconBadge name="check" size={76} />
            <Title style={{ textAlign: 'center' }}>
              {plural(done.n, done.sent ? 'invoice' : 'draft')} {done.sent ? 'sent' : 'saved'}
            </Title>
            <Body muted style={{ textAlign: 'center', maxWidth: 360 }}>
              {done.sent
                ? `${money(done.total)} in all. ${done.n === 1 ? 'They’ve been told and can pay' : 'Everyone’s been told and can pay'} straight away.`
                : `${money(done.total)} in all. Nobody sees them until you send them from Billing.`}
            </Body>
            <View style={{ alignSelf: 'stretch', maxWidth: 360, width: '100%', marginHorizontal: 'auto', marginTop: space.md }}>
              <Button
                label={done.sent ? 'Back to Billing' : 'Check them in Billing'}
                onPress={() => router.dismissTo('/yard/billing')}
              />
              {!db.yard.autoInvoice?.on && (
                <Button
                  variant="ghost"
                  icon="repeat"
                  label="Do this by itself every month"
                  onPress={() => router.replace('/invoice/auto')}
                  style={{ marginTop: space.sm }}
                />
              )}
            </View>
          </View>
        </Screen>
      </>
    );

  const part = db.horses.find((h) => h.id === partFor);
  const ownerRow = (p: (typeof plan)[number], last: boolean) => {
    const on = !skip.includes(p.owner.id);
    const shown = open.includes(p.owner.id);
    const mine = db.horses.filter((h) => h.ownerId === p.owner.id);
    const count = (kind: 'service' | 'lesson') => p.lines.filter((l) => l.from?.[kind]).length;
    const skipped = mine.filter((h) => parts[h.id]?.days === 0);
    const names = p.lines.flatMap((l) => mine.find((h) => h.id === l.from?.livery?.horseId)?.name ?? []);
    const summary = [
      names.join(', ') || (mine.some((h) => liveryBilled(db, h, month)) && 'Livery already invoiced'),
      count('service') > 0 && plural(count('service'), 'extra'),
      count('lesson') > 0 && plural(count('lesson'), 'lesson'),
    ].filter(Boolean);
    return (
      <View key={p.owner.id} style={!last && styles.listDivider}>
        <Row gap={space.md} style={{ minHeight: 64 }}>
          <Pressable
            onPress={() => setSkip((s) => (on ? [...s, p.owner.id] : s.filter((x) => x !== p.owner.id)))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={`Invoice ${p.owner.name}`}
            hitSlop={10}
          >
            <Tick on={on} />
          </Pressable>
          <Pressable
            onPress={() => setOpen((s) => (shown ? s.filter((x) => x !== p.owner.id) : [...s, p.owner.id]))}
            accessibilityRole="button"
            aria-expanded={shown}
            accessibilityLabel={`${p.owner.name}, ${money(p.total)}. ${shown ? 'Hide' : 'Show'} what’s on it`}
            style={({ pressed }: Press) => [
              { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: 10 },
              eased,
              pressed && { opacity: 0.6 },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.listTitle, !on && { color: colors.muted }]}>{p.owner.name}</Text>
              <Small>{on ? summary.join(' · ') : 'Not this time'}</Small>
            </View>
            <Amount value={p.total} color={on ? colors.ink : colors.muted} />
            <Icon name={shown ? 'chevron-up' : 'chevron-down'} color={colors.faint} />
          </Pressable>
        </Row>
        {shown && (
          <View
            style={{
              marginLeft: 36,
              marginBottom: space.md,
              paddingLeft: space.md,
              borderLeftWidth: 2,
              borderLeftColor: colors.oat,
            }}
          >
            {p.lines.map((l) => {
              const h = mine.find((x) => x.id === l.from?.livery?.horseId);
              return (
                <View key={l.id} style={{ paddingVertical: 5 }}>
                  <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
                    <Small style={{ flex: 1, color: colors.ink }}>
                      {h ? `${h.name} · ${h.livery} livery` : `${l.qty > 1 ? `${l.qty} × ` : ''}${l.description}`}
                    </Small>
                    <Small style={[tabular, { color: colors.ink }]}>{money(l.qty * l.unitPrice)}</Small>
                  </Row>
                  {h && (
                    <LinkText
                      label={parts[h.id] ? `${partWords(parts[h.id], month)}. Change` : 'Here for part of the month?'}
                      onPress={() => setPartFor(h.id)}
                    />
                  )}
                </View>
              );
            })}
            {skipped.map((h) => (
              <View key={h.id} style={{ paddingVertical: 5 }}>
                <Small>{h.name}, not charged this month</Small>
                <LinkText label="Change" onPress={() => setPartFor(h.id)} />
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Invoice everyone' }} />
      <Screen
        footer={
          chosen.length > 0 ? (
            <>
              <Row style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: space.sm }}>
                <Small>{`${plural(chosen.length, 'invoice')} for ${name}`}</Small>
                <Figure size={22}>{money(total)}</Figure>
              </Row>
              <Row>
                <Button variant="secondary" label="Save drafts" style={{ flex: 1 }} onPress={() => make(false)} />
                <Button
                  icon="send"
                  label={`Send ${chosen.length}`}
                  style={{ flex: 1 }}
                  onPress={() =>
                    confirm(
                      `Send ${plural(chosen.length, 'invoice')} for ${name}, ${money(total)} in all? ${chosen.length === 1 ? 'The owner gets' : 'Each owner gets'} a notification and can pay straight away.`,
                      () => make(true),
                      'Send',
                    )
                  }
                />
              </Row>
            </>
          ) : undefined
        }
      >
        <Segmented
          label="Which month"
          options={months.map((m) => ({ key: m, label: monthName(m).split(' ')[0] }))}
          value={month}
          onChange={(m) => {
            setMonth(m);
            setParts({});
          }}
        />
        {chosen.length > 0 && !pay?.accountNumber && !pay?.cardLink && !cards?.ready && (
          <Notice
            icon="credit-card"
            tone="rose"
            title="Owners won’t know how to pay"
            text="Add your bank details once and they go on every invoice."
            onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Payments' } })}
          />
        )}

        {plan.length > 0 ? (
          <Section title={`${name}’s invoices`} note="Tap one to see what’s on it. Untick anyone to leave out.">
            <Card list>{plan.map((p, i) => ownerRow(p, i === plan.length - 1))}</Card>
            {billed.length > 0 && (
              <Small style={{ marginTop: space.sm }}>
                Already invoiced for {name}: {billed.map((o) => o.name).join(', ')}.
              </Small>
            )}
          </Section>
        ) : (
          <Card style={{ marginBottom: space.xl }}>
            {billed.length ? (
              <Empty icon="check" title={`${name} is done`} text="Everyone’s been invoiced for this month." />
            ) : (
              <Empty
                icon="users"
                title="Nobody to invoice yet"
                text="Once your horse owners have added their horses, their livery shows up here."
                action={
                  owners.length ? undefined : { label: 'Invite horse owners', icon: 'send', onPress: () => inviteOwners(db) }
                }
              />
            )}
          </Card>
        )}

        {leftOff.length > 0 && (
          <Card list style={{ marginBottom: space.xl }}>
            {leftOff.map((h, i) => (
              <ListItem
                key={h.id}
                last={i === leftOff.length - 1}
                title={h.name}
                subtitle={`Not charged for ${name}`}
                side={<LinkText label="Change" onPress={() => setPartFor(h.id)} />}
              />
            ))}
          </Card>
        )}

        {plan.length > 0 && (
          <Section title="Options">
            <View style={wide ? { flexDirection: 'row', gap: space.lg } : undefined}>
              <View style={wide && { flex: 1 }}>
                <DateField label="Invoice date" value={issued} onChange={setIssued} />
              </View>
              <View style={wide && { flex: 1 }}>
                <DateField label="To be paid by" value={due} onChange={setDueDate} />
              </View>
            </View>
            <Toggle
              label="Add extras and lessons"
              hint="Anything done that isn’t on an invoice yet."
              value={extras}
              onChange={setExtras}
            />
          </Section>
        )}
        <Card list>
          <ListItem
            last
            title="Automatic monthly invoices"
            subtitle={
              db.yard.autoInvoice?.on ? 'On. Change the day or how they’re sent.' : 'Let the app do this for you every month.'
            }
            left={<IconBadge name="repeat" tone={db.yard.autoInvoice?.on ? 'moss' : 'oat'} size={40} />}
            onPress={() => router.push('/invoice/auto')}
          />
        </Card>
      </Screen>
      {part && (
        <PartMonth
          key={part.id}
          horse={part}
          month={month}
          value={parts[part.id]}
          canSkip
          onClose={() => setPartFor(undefined)}
          onSave={(p) => {
            setParts((s) => {
              const next = { ...s };
              if (p) next[part.id] = p;
              else delete next[part.id];
              return next;
            });
            if (p) toast(p.days ? `${part.name}: ${partWords(p, month)}` : `${part.name} left off for ${name}`);
          }}
        />
      )}
    </>
  );
}

export default only(['yard'], InvoiceRun, 'billing');
