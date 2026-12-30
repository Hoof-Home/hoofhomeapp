import { Stack, router } from 'expo-router';
import React, { useState } from 'react';

import { BarKey, BarRow, Behind } from '@/components/charts';
import { only } from '@/components/guards';
import {
  Button,
  Card,
  Chips,
  Columns,
  Empty,
  Eyebrow,
  Figure,
  FilterChips,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  Strong,
} from '@/components/ui';
import { fileName, invoicesBetween, monthEnd, saveCsv } from '@/data/accounts';
import { lastMonth, monthName, monthOf, monthlyLivery } from '@/data/billing';
import { on } from '@/data/features';
import { useStore } from '@/data/store';
import { BEDDINGS, FORAGES } from '@/data/types';
import type { DB, Horse, LiveryType } from '@/data/types';
import {
  barnsOf,
  formatDate,
  horseBarn,
  horseWhere,
  invoiceOutstanding,
  invoiceTotal,
  money,
  personName,
  plural,
  priceGroups,
  takesQuantity,
  today,
} from '@/data/util';
import { colors, space } from '@/theme';

type Group = { label: string; note?: string; horses: Horse[]; detail?: (h: Horse) => string | undefined };

/** What a yard owner wants to know at a glance: how full the yard is, what's coming in, and what to order. */
function Reports() {
  const { db } = useStore();
  const [barn, setBarn] = useState('all');
  const [open, setOpen] = useState<string>();
  const barns = barnsOf(db).filter((b) => db.horses.some((h) => horseBarn(db, h) === b));
  const horses = db.horses.filter((h) => barn === 'all' || horseBarn(db, h) === barn);
  const toggle = (key: string) => setOpen(open === key ? undefined : key);

  if (!db.horses.length)
    return (
      <>
        <Stack.Screen options={{ title: 'Reports' }} />
        <Screen>
          <Empty
            icon="bar-chart-2"
            title="Nothing to report yet"
            text="Once there are horses on the yard you’ll see how full it is, what’s coming in, and how much hay and bedding to order."
            action={{ label: 'Add a horse', icon: 'plus', onPress: () => router.push('/horse/edit') }}
          />
        </Screen>
      </>
    );

  const forage: Group[] = [
    ...FORAGES.map((f) => ({
      label: f,
      horses: horses.filter((h) => h.feeding.forage?.includes(f)),
      detail: (h: Horse) => h.feeding.hay,
    })),
    { label: 'Not set yet', horses: horses.filter((h) => !h.feeding.forage?.length) },
  ];
  const both = horses.filter((h) => FORAGES.every((f) => h.feeding.forage?.includes(f))).length;
  const bedding: Group[] = [
    ...BEDDINGS.map((b) => ({
      label: b,
      horses: horses.filter((h) => h.bedding?.includes(b)),
      detail: (h: Horse) => (b === 'Other' ? h.beddingOther : undefined),
    })),
    { label: 'Not set yet', horses: horses.filter((h) => !h.bedding?.length) },
  ];
  const livery: Group[] = (Object.keys(db.yard.liveryPrices) as LiveryType[]).map((t) => {
    const them = horses.filter((h) => h.livery === t);
    const comes = monthlyLivery(db, them);
    return { label: t, horses: them, note: comes ? `${money(comes)} a month` : undefined };
  });
  const sexes: Group[] = (
    [
      ['Mare', 'Mares'],
      ['Gelding', 'Geldings'],
      ['Stallion', 'Stallions'],
      ['Filly', 'Fillies'],
      ['Colt', 'Colts'],
    ] as const
  ).map(([sex, label]) => ({ label, horses: horses.filter((h) => h.sex === sex), detail: (h) => h.breed }));

  // How many horses each choice covers, out of all of them. Tap one to see which.
  const chart = (section: string, groups: Group[]) => {
    const shown = groups.filter((g) => g.horses.length > 0);
    return (
      <Card style={{ paddingVertical: 4 }}>
        {shown.map((g, i) => {
          const key = `${section}:${g.label}`;
          return (
            <BarRow
              key={key}
              label={g.label}
              figure={String(g.horses.length)}
              value={g.horses.length}
              of={horses.length}
              track
              note={g.note}
              alert={g.label === 'Not set yet'}
              last={i === shown.length - 1}
              open={open === key}
              onPress={() => toggle(key)}
            >
              <Behind
                items={g.horses.map((h) => ({
                  key: h.id,
                  title: h.name,
                  subtitle: [horseWhere(db, h.id), personName(db, h.ownerId), g.detail?.(h)].filter(Boolean).join(' · '),
                  onPress: () => router.push(`/horse/${h.id}`),
                }))}
              />
            </BarRow>
          );
        })}
      </Card>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Reports' }} />
      <Screen roomy>
        <Columns min={150}>
          {on(db, 'billing') && <MonthlyLivery />}
          <StablesFull />
        </Columns>
        <Spacer h={space.xl} />
        <Columns min={320} gap={space.xl}>
          {on(db, 'billing') && <MoneyIn />}
          <Barns />
        </Columns>

        <Section title="Horses and what they need" note="Tap a row to see which horses.">
          {barns.length > 1 && (
            <FilterChips
              label="Which barn"
              options={[
                { key: 'all', label: 'All', count: db.horses.length },
                ...barns.map((b) => ({ key: b, label: b, count: db.horses.filter((h) => horseBarn(db, h) === b).length })),
              ]}
              value={barn}
              onChange={setBarn}
            />
          )}
          <Columns min={380} gap={space.xl}>
            <Section title="Hay and haylage" sub>
              {chart('forage', forage)}
              {both > 0 && (
                <Small style={{ marginTop: space.sm }}>{both === 1 ? '1 horse is' : `${both} horses are`} on both.</Small>
              )}
            </Section>
            <Section title="Bedding" sub>
              {chart('bedding', bedding)}
            </Section>
            <Section title="Livery" sub>
              {chart('livery', livery)}
            </Section>
            <Section title="Mares and geldings" sub>
              {chart('sex', sexes)}
            </Section>
          </Columns>
        </Section>

        {on(db, 'services') && <Extras horses={horses} open={open} toggle={toggle} />}

        <Button
          variant="secondary"
          icon="download"
          label="Download as a spreadsheet"
          onPress={() => saveCsv(`${fileName(db)}-horses.csv`, horseRows(db, horses))}
        />
        <Small style={{ marginTop: space.sm, textAlign: 'center' }}>
          Every horse with its owner, stable, turnout, feed, bedding and worming.
        </Small>
        <Spacer h={space.xl} />
      </Screen>
    </>
  );
}

/** What everyone's livery comes to in a full month. */
function MonthlyLivery() {
  const { db } = useStore();
  const paying = db.horses.filter((h) => monthlyLivery(db, [h]) > 0).length;
  return (
    <Card style={{ flex: 1 }}>
      <Small>Livery each month</Small>
      <Figure size={28}>{money(monthlyLivery(db, db.horses))}</Figure>
      <Small>from {plural(paying, 'horse')}</Small>
    </Card>
  );
}

const taken = (db: DB, stableId: string) => db.horses.some((h) => h.stableId === stableId);

function StablesFull() {
  const { db } = useStore();
  const full = db.stables.filter((s) => taken(db, s.id)).length;
  const free = db.stables.length - full;
  return (
    <Card style={{ flex: 1 }}>
      <Small>Stables full</Small>
      <Figure size={28}>{`${full} of ${db.stables.length}`}</Figure>
      <Small>{free ? `${free} free` : db.stables.length ? 'Every one’s taken' : 'No stables added yet'}</Small>
    </Card>
  );
}

/** The last six months: what was invoiced, and how much of it has been paid. */
function MoneyIn() {
  const { db } = useStore();
  const thisMonth = monthOf(today());
  const months: string[] = [];
  for (let m = thisMonth; months.length < 6; m = lastMonth(m)) months.push(m);
  const rows = months.map((m) => {
    const invoices = invoicesBetween(db, `${m}-01`, monthEnd(m));
    const total = invoices.reduce((n, i) => n + invoiceTotal(i), 0);
    const left = invoices.reduce((n, i) => n + Math.max(0, invoiceOutstanding(db, i)), 0);
    return { m, total, left, n: invoices.length };
  });
  // Nothing before the yard's first invoice.
  while (rows.length > 1 && !rows[rows.length - 1].n) rows.pop();
  const most = Math.max(...rows.map((r) => r.total));
  return (
    <Section
      title="Money in"
      note="What you invoiced each month, and how much has been paid."
      action={most > 0 ? { label: 'Export', icon: 'download', onPress: () => router.push('/accounts') } : undefined}
    >
      {most > 0 ? (
        <Card style={{ paddingVertical: 4 }}>
          <BarKey solid="Paid" pale="Still to come" />
          {rows.map((r, i) => (
            <BarRow
              key={r.m}
              label={`${monthName(r.m).split(' ')[0]}${r.m === thisMonth ? ' so far' : ''}`}
              figure={money(r.total)}
              value={r.total - r.left}
              rest={r.left}
              of={most}
              note={!r.n ? 'No invoices' : r.left > 0.005 ? `${money(r.left)} still to come` : 'All paid'}
              last={i === rows.length - 1}
            />
          ))}
        </Card>
      ) : (
        <Card>
          <Empty
            icon="file-text"
            text="Once you’ve sent some invoices you’ll see each month here."
            action={{ label: 'Make an invoice', icon: 'plus', onPress: () => router.push('/invoice/new') }}
          />
        </Card>
      )}
    </Section>
  );
}

/** How many stables are taken in each barn. */
function Barns() {
  const { db } = useStore();
  const barns = barnsOf(db)
    .map((b) => ({ name: b, stables: db.stables.filter((s) => s.block === b) }))
    .filter((b) => b.stables.length > 0);
  if (!barns.length) return null;
  return (
    <Section title="Stables" note="How many are taken in each barn.">
      <Card style={{ paddingVertical: 4 }}>
        {barns.map((b, i) => {
          const full = b.stables.filter((s) => taken(db, s.id)).length;
          return (
            <BarRow
              key={b.name}
              label={b.name}
              figure={`${full} of ${b.stables.length}`}
              value={full}
              of={b.stables.length}
              track
              last={i === barns.length - 1}
            />
          );
        })}
      </Card>
    </Section>
  );
}

const PERIODS = ['This month', 'Last month', 'This year'] as const;
type Period = (typeof PERIODS)[number];

/** Feed, bedding and anything else owners have asked for, not counting what the yard couldn't do. */
function Extras({ horses, open, toggle }: { horses: Horse[]; open?: string; toggle: (key: string) => void }) {
  const { db } = useStore();
  const [period, setPeriod] = useState<Period>('This month');
  const month = monthOf(today());
  const from = period === 'This year' ? `${month.slice(0, 4)}-01-01` : `${period === 'Last month' ? lastMonth(month) : month}-01`;
  const to = period === 'Last month' ? `${month}-01` : '9999';
  const ids = new Set(horses.map((h) => h.id));
  const asked = db.serviceRequests.filter(
    (r) => ids.has(r.horseId) && r.date >= from && r.date < to && r.status !== 'Cancelled' && r.status !== 'Not done',
  );
  const items = db.services
    .map((s) => {
      const requests = asked.filter((r) => r.serviceId === s.id).sort((a, b) => b.date.localeCompare(a.date));
      const qty = requests.reduce((n, r) => n + (r.quantity ?? 1), 0);
      return { s, requests, qty, total: qty * s.price };
    })
    .filter((x) => x.requests.length > 0);
  const most = Math.max(0, ...items.map((x) => x.total));
  // Feed and bedding first, for ordering, then the rest in the price list's order.
  const groups = priceGroups(items.map((x) => x.s)).sort(
    ([, a], [, b]) => Number(takesQuantity(b[0])) - Number(takesQuantity(a[0])),
  );
  return (
    <Section title="Extras" note="Feed, bedding and services, whether owners asked for them or you logged them.">
      <Chips options={PERIODS} value={period} onChange={setPeriod} />
      {!items.length ? (
        <Card>
          <Empty icon="shopping-bag" text={`Nobody’s asked for any extras ${period.toLowerCase()}.`} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {groups.map(([category, services], g) => (
            <React.Fragment key={category}>
              {groups.length > 1 && <Eyebrow style={{ marginTop: g ? space.lg : space.md }}>{category}</Eyebrow>}
              {services.map((s, i) => {
                const x = items.find((y) => y.s.id === s.id)!;
                const key = `item:${s.id}`;
                return (
                  <BarRow
                    key={s.id}
                    label={s.name}
                    figure={money(x.total)}
                    value={x.total}
                    of={most}
                    note={`${x.qty} asked for`}
                    last={i === services.length - 1}
                    open={open === key}
                    onPress={() => toggle(key)}
                  >
                    <Behind
                      items={x.requests.map((r) => ({
                        key: r.id,
                        title: `${db.horses.find((h) => h.id === r.horseId)?.name ?? 'Horse'}, ${r.quantity ?? 1} × ${money(s.price)}`,
                        subtitle: [
                          formatDate(r.date),
                          personName(db, r.ownerId),
                          r.status === 'Requested' ? 'Not accepted yet' : r.status,
                        ].join(' · '),
                        onPress: () => router.push(`/request?id=${r.id}`),
                      }))}
                    />
                  </BarRow>
                );
              })}
            </React.Fragment>
          ))}
          <Row
            style={{
              justifyContent: 'space-between',
              paddingVertical: space.md,
              borderTopWidth: 1,
              borderTopColor: colors.stone,
            }}
          >
            <Strong>In all</Strong>
            <Strong>{money(items.reduce((n, x) => n + x.total, 0))}</Strong>
          </Row>
        </Card>
      )}
    </Section>
  );
}

/** Every horse, one row each, for a spreadsheet. */
function horseRows(db: DB, horses: Horse[]): string[][] {
  const yes = (v?: boolean) => (v ? 'Yes' : '');
  return [
    [
      'Horse',
      'Owner',
      'Sex',
      'Livery',
      'Barn',
      'Stable',
      'Winter turnout',
      'Summer turnout',
      'Hay',
      'Haylage',
      'Forage amount',
      'Straw',
      'Shavings',
      'Other bedding',
      'WEC programme',
      'Last WEC',
      'WEC result',
      'Last wormed',
      'Wormer',
    ],
    ...horses.map((h) => [
      h.name,
      personName(db, h.ownerId),
      h.sex,
      h.livery,
      horseBarn(db, h) ?? '',
      db.stables.find((s) => s.id === h.stableId)?.name ?? '',
      h.turnoutWinter ?? '',
      h.turnoutSummer ?? '',
      yes(h.feeding.forage?.includes('Hay')),
      yes(h.feeding.forage?.includes('Haylage')),
      h.feeding.hay,
      yes(h.bedding?.includes('Straw')),
      yes(h.bedding?.includes('Shavings')),
      h.bedding?.includes('Other') ? h.beddingOther || 'Yes' : '',
      yes(h.worming?.wec),
      h.worming?.lastWec ?? '',
      h.worming?.wecResult ?? '',
      h.worming?.lastWormed ?? '',
      h.worming?.wormer ?? '',
    ]),
  ];
}

export default only(['yard'], Reports);
