import { Stack, router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import {
  Body,
  Button,
  Card,
  Checkbox,
  Chips,
  DateField,
  Field,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  Toggle,
} from '@/components/ui';
import {
  billedFor,
  dailyRate,
  daysInMonth,
  monthName,
  monthOf,
  nextMonth,
  partMonth,
  planRun,
  runInvoices,
} from '@/data/billing';
import { useMe, useStore } from '@/data/store';
import type { AutoInvoice } from '@/data/types';
import { addDays, formatDate, money, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const DUE_OPTIONS = ['7 days', '14 days', '28 days', '30 days'] as const;

/** Every horse owner's invoice for a month in one go, with part months for horses that came or went; and the automatic monthly run. */
function InvoiceRun() {
  const { db, mutate } = useStore();
  const me = useMe();
  const t = today();
  const months = [monthOf(t), nextMonth(monthOf(t))];
  const [month, setMonth] = useState(months[0]);
  const [issued, setIssued] = useState(t);
  const [due, setDue] = useState(addDays(t, 14));
  const [extras, setExtras] = useState(true);
  const [skip, setSkip] = useState<string[]>([]);
  const [days, setDays] = useState<Record<string, string>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [result, setResult] = useState('');

  const all = daysInMonth(month);
  const dayCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(days)) {
      const n = Math.floor(Number(v));
      if (v.trim() !== '' && n >= 0 && n < all) out[id] = n;
    }
    return out;
  }, [days, all]);
  // A daily charge the yard owner typed for a part month, in place of the share of the monthly fee.
  const dailyRates = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(rates)) {
      const n = Number(v.replace(/[^\d.]/g, ''));
      if (v.trim() !== '' && n > 0 && (dayCounts[id] ?? 0) > 0) out[id] = n;
    }
    return out;
  }, [rates, dayCounts]);
  const done = billedFor(db, month);
  const owners = db.users.filter((u) => u.role === 'owner');
  const options = { month, issued, due, extras, send: true, days: dayCounts, daily: dailyRates };
  const plan = planRun(db, options);
  const chosen = plan.filter((p) => !skip.includes(p.owner.id));
  const total = chosen.reduce((s, p) => s + p.total, 0);

  const go = (send: boolean) => {
    if (!chosen.length) return;
    mutate((d) => {
      runInvoices(d, { ...options, send, ownerIds: chosen.map((p) => p.owner.id) }, me.id);
    });
    setResult(
      send
        ? `Sent ${chosen.length} invoice${chosen.length === 1 ? '' : 's'} for ${money(total)}. Owners have been notified.`
        : `Saved ${chosen.length} draft${chosen.length === 1 ? '' : 's'} for ${money(total)}. Check them in Billing, then send.`,
    );
    setDays({});
    setRates({});
    setSkip([]);
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Invoice everyone' }} />
      <Screen>
        <Small style={{ marginBottom: space.md }}>
          Makes one invoice per horse owner: each horse's livery for the month
          {extras ? ', plus requested extras and lessons not yet billed' : ''}. If a horse arrived or left part way through the
          month, change its days: the price is worked out from the monthly fee, or set your own charge a day.
        </Small>
        <Chips
          label="Month"
          options={months.map((m) => monthName(m))}
          value={monthName(month)}
          onChange={(v) => setMonth(months.find((m) => monthName(m) === v)!)}
        />
        <DateField label="Invoice date" value={issued} onChange={setIssued} />
        <DateField label="Payment due" value={due} onChange={setDue} />
        <Toggle label="Add extras and lessons not yet billed" value={extras} onChange={setExtras} />

        {!!result && (
          <Card tone="moss" style={{ marginBottom: space.lg }}>
            <Body>{result}</Body>
            <Spacer h={space.sm} />
            <Button small variant="secondary" label="Go to Billing" onPress={() => router.replace('/yard/billing')} />
          </Card>
        )}

        <Section title={`Invoices for ${monthName(month)}`}>
          {plan.length === 0 && (
            <Body muted>
              {owners.some((o) => done.has(o.id)) ? 'Everyone has been invoiced for this month.' : 'No horses to invoice yet.'}
            </Body>
          )}
          {plan.map((p) => {
            const on = !skip.includes(p.owner.id);
            const horses = db.horses.filter((h) => h.ownerId === p.owner.id);
            return (
              <Card key={p.owner.id} style={{ marginBottom: space.sm, opacity: on ? 1 : 0.6 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Checkbox
                      label={p.owner.name}
                      value={on}
                      onChange={(v) => setSkip((s) => (v ? s.filter((x) => x !== p.owner.id) : [...s, p.owner.id]))}
                    />
                  </View>
                  <Text style={{ fontFamily: fonts.serif, fontSize: 20, color: colors.forest }}>{money(p.total)}</Text>
                </Row>
                {horses.map((h) => {
                  const monthly = db.yard.liveryPrices[h.livery];
                  const n = dayCounts[h.id];
                  return (
                    <Row key={h.id} style={{ alignItems: 'center', marginTop: space.xs }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink }}>
                          {h.name} · {h.livery} livery
                        </Text>
                        <Small>
                          {n === undefined
                            ? `Whole month · ${money(monthly)}`
                            : n === 0
                              ? 'Not charged this month'
                              : dailyRates[h.id]
                                ? `${n} days at ${money(dailyRates[h.id])} a day · ${money(n * dailyRates[h.id])}`
                                : `${n} of ${all} days · ${money(partMonth(monthly, n, month))}`}
                        </Small>
                      </View>
                      <View style={{ width: 92 }}>
                        <Field
                          label="Days"
                          accessibilityLabel={`Days for ${h.name}`}
                          keyboardType="number-pad"
                          value={days[h.id] ?? ''}
                          placeholder={String(all)}
                          onChangeText={(v) => setDays((d) => ({ ...d, [h.id]: v }))}
                        />
                      </View>
                      {!!n && (
                        <View style={{ width: 92, marginLeft: space.sm }}>
                          <Field
                            label="£ a day"
                            accessibilityLabel={`Daily charge for ${h.name}`}
                            keyboardType="decimal-pad"
                            value={rates[h.id] ?? ''}
                            placeholder={dailyRate(monthly, month).toFixed(2)}
                            onChangeText={(v) => setRates((r) => ({ ...r, [h.id]: v }))}
                          />
                        </View>
                      )}
                    </Row>
                  );
                })}
                {(() => {
                  const extrasN = p.lines.length - horses.filter((h) => dayCounts[h.id] !== 0).length;
                  return extrasN > 0 ? (
                    <Small style={{ marginTop: space.xs }}>
                      + {extrasN} extra{extrasN === 1 ? '' : 's'} not yet billed
                    </Small>
                  ) : null;
                })()}
              </Card>
            );
          })}
          {owners.filter((o) => done.has(o.id)).length > 0 && (
            <Small style={{ marginTop: space.sm }}>
              Already invoiced for {monthName(month)}:{' '}
              {owners
                .filter((o) => done.has(o.id))
                .map((o) => o.name)
                .join(', ')}
              .
            </Small>
          )}
        </Section>

        {chosen.length > 0 && (
          <>
            <Row style={{ justifyContent: 'space-between', marginBottom: space.md }}>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>
                {chosen.length} invoice{chosen.length === 1 ? '' : 's'}
              </Text>
              <Text style={{ fontFamily: fonts.serif, fontSize: 22, color: colors.forest }}>{money(total)}</Text>
            </Row>
            <Button
              icon="send"
              label={`Send ${chosen.length} invoice${chosen.length === 1 ? '' : 's'}`}
              onPress={() => go(true)}
            />
            <Spacer h={space.sm} />
            <Button variant="secondary" label="Save as drafts to check first" onPress={() => go(false)} />
            <Spacer h={space.sm} />
            <Small style={{ textAlign: 'center' }}>Owners get a notification when their invoice is sent.</Small>
          </>
        )}
        <Spacer h={space.xl} />
        <AutoSettings />
      </Screen>
    </>
  );
}

/** The automatic monthly run: on or off, which day, when payment is due, and whether to send or hold as drafts. */
function AutoSettings() {
  const { db, mutate } = useStore();
  const t = today();
  const a: AutoInvoice = db.yard.autoInvoice ?? { on: false, day: 1, dueDays: 14, send: false, extras: true };
  const [dayText, setDayText] = useState(String(a.day));
  const set = (patch: Partial<AutoInvoice>) =>
    mutate((d) => {
      const next = { ...a, ...patch };
      // Switching it on, or moving the day, starts it from this month if the day is still to come, otherwise next month.
      if (patch.on || patch.day !== undefined) {
        next.startFrom = Number(t.slice(8, 10)) < next.day ? monthOf(t) : nextMonth(monthOf(t));
      }
      d.yard.autoInvoice = next;
    });
  const thisMonth = monthOf(t);
  const nextRunMonth =
    a.lastRun === thisMonth || Number(t.slice(8, 10)) >= a.day || (a.startFrom && a.startFrom > thisMonth)
      ? nextMonth(thisMonth)
      : thisMonth;
  const nextRun = `${nextRunMonth}-${String(a.day).padStart(2, '0')}`;

  return (
    <Section title="Automatic monthly invoices">
      <Card>
        <Toggle
          label="Make invoices every month"
          value={a.on}
          onChange={(v) => set({ on: v })}
          hint="Each month on the day you choose, everyone's livery invoice is made for you."
        />
        {a.on && (
          <>
            <Field
              label="Day of the month"
              hint="1 to 28, so it happens every month."
              keyboardType="number-pad"
              value={dayText}
              onChangeText={(v) => {
                setDayText(v);
                const n = Math.floor(Number(v));
                if (n >= 1 && n <= 28) set({ day: n });
              }}
            />
            <Chips
              label="Payment due"
              options={DUE_OPTIONS}
              value={`${a.dueDays} days` as (typeof DUE_OPTIONS)[number]}
              onChange={(v) => set({ dueDays: Number(v.split(' ')[0]) })}
            />
            <Chips
              label="When they're made"
              options={['Send to owners straight away', 'Save as drafts for me to check'] as const}
              value={a.send ? 'Send to owners straight away' : 'Save as drafts for me to check'}
              onChange={(v) => set({ send: v.startsWith('Send') })}
            />
            <Toggle label="Add extras and lessons not yet billed" value={a.extras} onChange={(v) => set({ extras: v })} />
            <Body>
              Next: {formatDate(nextRun, { year: true })}, due {formatDate(addDays(nextRun, a.dueDays))}.{' '}
              {a.send ? 'Owners are notified when theirs arrives.' : "You'll get a notification to check and send them."}
            </Body>
          </>
        )}
      </Card>
    </Section>
  );
}

export default only(['yard'], InvoiceRun, 'billing');
