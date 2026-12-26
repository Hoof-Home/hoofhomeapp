import { Stack } from 'expo-router';
import React from 'react';

import { only } from '@/components/guards';
import { Card, ChoiceTiles, Chips, Notice, Screen, Section, Select, Small, Toggle } from '@/components/ui';
import { monthOf, nextMonth } from '@/data/billing';
import { useStore } from '@/data/store';
import type { AutoInvoice } from '@/data/types';
import { addDays, formatDate, today } from '@/data/util';
import { space } from '@/theme';

const DUE = ['7 days', '14 days', '28 days', '30 days'] as const;
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const DAYS = Array.from({ length: 28 }, (_, i) => ordinal(i + 1));

/** Monthly invoices that make themselves: which day, how long owners have to pay, and whether to check them first. */
function AutoInvoices() {
  const { db, mutate } = useStore();
  const t = today();
  const a: AutoInvoice = db.yard.autoInvoice ?? { on: false, day: 1, dueDays: 14, send: false, extras: true };
  const day = Number(t.slice(8, 10));
  const set = (patch: Partial<AutoInvoice>) =>
    mutate((d) => {
      const next = { ...a, ...patch };
      // Switching it on, or moving the day, starts it from this month if the day is still to come, otherwise next month.
      if (patch.on || patch.day !== undefined) next.startFrom = day < next.day ? monthOf(t) : nextMonth(monthOf(t));
      d.yard.autoInvoice = next;
    });
  const thisMonth = monthOf(t);
  const waitsForNext = a.lastRun === thisMonth || day >= a.day || (!!a.startFrom && a.startFrom > thisMonth);
  const next = `${waitsForNext ? nextMonth(thisMonth) : thisMonth}-${String(a.day).padStart(2, '0')}`;

  return (
    <>
      <Stack.Screen options={{ title: 'Automatic invoices' }} />
      <Screen>
        <Card style={{ paddingBottom: 4, marginBottom: space.lg }}>
          <Toggle
            label="Invoice everyone each month"
            hint="Everyone’s livery, ready on the day you choose."
            value={a.on}
            onChange={(v) => set({ on: v })}
          />
        </Card>
        {a.on && (
          <>
            <Notice
              icon="calendar"
              tone="moss"
              title={`Next one: ${formatDate(next, { year: true })}`}
              text={`To be paid by ${formatDate(addDays(next, a.dueDays))}. ${
                a.send ? 'Owners are told when theirs arrives.' : 'You’ll be told when they’re ready to check.'
              }`}
            />
            <Section title="When">
              <Select
                label="Day of the month"
                options={DAYS}
                value={ordinal(a.day)}
                onChange={(v) => set({ day: Number.parseInt(v, 10) })}
              />
              <Chips
                label="Time to pay"
                options={DUE}
                value={`${a.dueDays} days` as (typeof DUE)[number]}
                onChange={(v) => set({ dueDays: Number.parseInt(v, 10) })}
              />
            </Section>
            <Section title="Then what?">
              <ChoiceTiles
                single
                label="What happens when they’re made"
                value={[a.send ? 'send' : 'draft']}
                onToggle={(v) => set({ send: v === 'send' })}
                items={[
                  {
                    key: 'draft',
                    icon: 'eye',
                    label: 'Let me check them',
                    hint: 'Saved as drafts for you to look over and send',
                  },
                  { key: 'send', icon: 'send', label: 'Send them for me', hint: 'Owners get theirs that day' },
                ]}
              />
              <Card style={{ paddingBottom: 4, marginTop: space.md }}>
                <Toggle
                  label="Add extras and lessons"
                  hint="Anything done that isn’t on an invoice yet."
                  value={a.extras}
                  onChange={(v) => set({ extras: v })}
                />
              </Card>
            </Section>
          </>
        )}
        {!a.on && (
          <Small>
            One invoice for each owner, with their horses’ livery and any extras and lessons they’ve had. You can check them
            before they go, or let them send themselves.
          </Small>
        )}
      </Screen>
    </>
  );
}

export default only(['yard'], AutoInvoices, 'billing');
