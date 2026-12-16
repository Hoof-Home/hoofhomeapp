import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Button, Card, Chips, Icon, Row, Screen, Section, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import { BEDDINGS, FORAGES } from '@/data/types';
import type { Horse } from '@/data/types';
import { barnsOf, formatDate, horseBarn, money, priceGroups, takesQuantity, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const PERIODS = ['This month', 'Last month', 'This year'] as const;
type Period = (typeof PERIODS)[number];

/** The first day of the period, as YYYY-MM-DD. */
function periodStart(p: Period): string {
  const [y, m] = today().split('-').map(Number);
  if (p === 'This year') return `${y}-01-01`;
  const d = new Date(y, m - 1 - (p === 'Last month' ? 1 : 0), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

type Group = { label: string; horses: Horse[]; detail: (h: Horse) => string };

/** Forage and bedding usage across the yard, so the yard owner can plan orders. */
function Reports() {
  const { db } = useStore();
  const [barn, setBarn] = useState('All barns');
  const [open, setOpen] = useState<string | undefined>();
  const horses = db.horses.filter((h) => barn === 'All barns' || horseBarn(db, h) === barn);
  const ownerName = (h: Horse) => db.users.find((u) => u.id === h.ownerId)?.name ?? '';
  const forage: Group[] = [
    ...FORAGES.map((f) => ({
      label: f,
      horses: horses.filter((h) => h.feeding.forage?.includes(f)),
      detail: (h: Horse) => h.feeding.hay,
    })),
    { label: 'Not set', horses: horses.filter((h) => !h.feeding.forage?.length), detail: () => '' },
  ];
  const bedding: Group[] = [
    ...BEDDINGS.map((b) => ({
      label: b,
      horses: horses.filter((h) => h.bedding?.includes(b)),
      detail: (h: Horse) => (b === 'Other' ? (h.beddingOther ?? '') : ''),
    })),
    { label: 'Not set', horses: horses.filter((h) => !h.bedding?.length), detail: () => '' },
  ];
  // Mares and geldings first, then any others the yard has.
  const SEXES: Horse['sex'][] = ['Mare', 'Gelding', 'Stallion', 'Filly', 'Colt'];
  const bySex: Group[] = SEXES.map((x) => ({
    label: x === 'Mare' ? 'Mares' : x === 'Gelding' ? 'Geldings' : x === 'Filly' ? 'Fillies' : `${x}s`,
    horses: horses.filter((h) => h.sex === x),
    detail: (h: Horse) => h.breed,
  })).filter((g) => g.horses.length > 0 || g.label === 'Mares' || g.label === 'Geldings');
  // Extras owners have asked for (feed, bedding and anything else), over a chosen time, not counting ones the yard said no to.
  const [period, setPeriod] = useState<Period>('This month');
  const from = periodStart(period);
  const to = period === 'Last month' ? periodStart('This month') : '9999';
  const horseIds = new Set(horses.map((h) => h.id));
  const asked = db.serviceRequests.filter(
    (r) => horseIds.has(r.horseId) && r.date >= from && r.date < to && r.status !== 'Cancelled' && r.status !== 'Not done',
  );
  const items = db.services
    .map((s) => {
      const rs = asked.filter((r) => r.serviceId === s.id).sort((a, b) => (a.date < b.date ? 1 : -1));
      const qty = rs.reduce((n, r) => n + (r.quantity ?? 1), 0);
      return { s, rs, qty };
    })
    .filter((x) => x.rs.length > 0);
  // Feed and bedding first, then the other extras, each in the price list's order.
  const itemGroups = priceGroups(items.map((x) => x.s)).sort(
    ([a, as], [b, bs]) => Number(takesQuantity(bs[0])) - Number(takesQuantity(as[0])) || a.localeCompare(b),
  );
  const askedTotal = items.reduce((n, x) => n + x.qty * x.s.price, 0);

  const both = horses.filter((h) => FORAGES.every((f) => h.feeding.forage?.includes(f))).length;

  const exportCsv = async () => {
    const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      [
        'Horse',
        'Owner',
        'Sex',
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
        ownerName(h),
        h.sex,
        horseBarn(db, h) ?? '',
        db.stables.find((s) => s.id === h.stableId)?.name ?? '',
        h.turnoutWinter ?? '',
        h.turnoutSummer ?? '',
        h.feeding.forage?.includes('Hay') ? 'Yes' : '',
        h.feeding.forage?.includes('Haylage') ? 'Yes' : '',
        h.feeding.hay,
        h.bedding?.includes('Straw') ? 'Yes' : '',
        h.bedding?.includes('Shavings') ? 'Yes' : '',
        h.bedding?.includes('Other') ? h.beddingOther || 'Yes' : '',
        h.worming?.wec ? 'Yes' : '',
        h.worming?.lastWec ?? '',
        h.worming?.wecResult ?? '',
        h.worming?.lastWormed ?? '',
        h.worming?.wormer ?? '',
      ]),
    ];
    const csv = rows.map((r) => r.map(q).join(',')).join('\n');
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'horses.csv';
      a.click();
    } else {
      await Share.share({ title: 'Forage and bedding', message: csv });
    }
  };

  // Just the number of horses on each option.
  const where = (h: Horse) => [horseBarn(db, h), db.stables.find((s) => s.id === h.stableId)?.name].filter(Boolean).join(' · ');

  // The number of horses on each option; tap one to list them.
  const renderGroups = (section: string, groups: Group[]) => {
    const shown = groups.filter((g) => g.label !== 'Not set' || g.horses.length > 0);
    return (
      <Card style={{ paddingVertical: 0 }}>
        {shown.map((g, i) => {
          const key = `${section}:${g.label}`;
          const isOpen = open === key;
          const notSet = g.label === 'Not set';
          return (
            <View key={g.label} style={{ borderBottomWidth: i === shown.length - 1 ? 0 : 0.5, borderBottomColor: colors.stone }}>
              <Pressable
                onPress={() => setOpen(isOpen ? undefined : key)}
                disabled={!g.horses.length}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`${g.label}: ${g.horses.length}`}
                style={({ pressed }) => [{ paddingVertical: 14 }, pressed && { opacity: 0.6 }]}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: notSet ? colors.rose : colors.ink }}>
                    {g.label}
                  </Text>
                  <Row gap={10}>
                    <Text style={{ fontFamily: fonts.serif, fontSize: 24, color: notSet ? colors.rose : colors.forest }}>
                      {g.horses.length}
                    </Text>
                    {g.horses.length > 0 && <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />}
                  </Row>
                </Row>
              </Pressable>
              {isOpen &&
                g.horses.map((h) => (
                  <Pressable
                    key={h.id}
                    onPress={() => router.push(`/horse/${h.id}`)}
                    style={({ pressed }) => [
                      { paddingVertical: 10, paddingLeft: space.md, borderTopWidth: 0.5, borderTopColor: colors.stone },
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <Row style={{ justifyContent: 'space-between' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink }}>{h.name}</Text>
                        <Small>{[where(h), ownerName(h), g.detail(h)].filter(Boolean).join(' · ')}</Small>
                      </View>
                      <Icon name="chevron-right" size={16} color={colors.faint} />
                    </Row>
                  </Pressable>
                ))}
              {isOpen && <Spacer h={space.sm} />}
            </View>
          );
        })}
      </Card>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Reports' }} />
      <Screen>
        <Small style={{ marginBottom: space.md }}>
          How many horses you have, how many are on each feed and bedding, and the feed, bedding and extras owners have asked for.
          Tap one to see more. Use it to plan hay, haylage and bedding orders.
        </Small>
        <Chips label="Barn" options={['All barns', ...barnsOf(db)]} value={barn} onChange={setBarn} />
        <Section title={`Horses · ${horses.length} in total`}>{renderGroups('sex', bySex)}</Section>
        <Section title="Hay & haylage">
          {renderGroups('forage', forage)}
          {both > 0 && (
            <Small style={{ marginTop: 6 }}>{both === 1 ? '1 horse is' : `${both} horses are`} on both hay and haylage.</Small>
          )}
        </Section>
        <Section title="Bedding">{renderGroups('bedding', bedding)}</Section>
        <Section title="Requested items">
          <Chips options={[...PERIODS]} value={period} onChange={(v) => setPeriod(v as Period)} />
          {items.length === 0 ? (
            <Card>
              <Small>No feed, bedding or other extras asked for {period.toLowerCase()}.</Small>
            </Card>
          ) : (
            <Card style={{ paddingVertical: 0 }}>
              {itemGroups.map(([cat, ss], gi) => (
                <View key={cat}>
                  <Text
                    style={{
                      fontFamily: fonts.sansBold,
                      fontSize: 11,
                      letterSpacing: 1.6,
                      textTransform: 'uppercase',
                      color: colors.saddle,
                      paddingTop: gi === 0 ? 14 : 18,
                    }}
                  >
                    {cat}
                  </Text>
                  {ss.map((s) => {
                    const x = items.find((y) => y.s.id === s.id)!;
                    const key = `item:${s.id}`;
                    const isOpen = open === key;
                    return (
                      <View key={s.id} style={{ borderBottomWidth: 0.5, borderBottomColor: colors.stone }}>
                        <Pressable
                          onPress={() => setOpen(isOpen ? undefined : key)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: isOpen }}
                          accessibilityLabel={`${s.name}: ${x.qty}`}
                          style={({ pressed }) => [{ paddingVertical: 12 }, pressed && { opacity: 0.6 }]}
                        >
                          <Row style={{ justifyContent: 'space-between' }}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{s.name}</Text>
                              <Small>
                                {x.rs.length === 1 ? '1 request' : `${x.rs.length} requests`} · {money(x.qty * s.price)}
                              </Small>
                            </View>
                            <Row gap={10}>
                              <Text style={{ fontFamily: fonts.serif, fontSize: 24, color: colors.forest }}>{x.qty}</Text>
                              <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
                            </Row>
                          </Row>
                        </Pressable>
                        {isOpen &&
                          x.rs.map((r) => {
                            const h = db.horses.find((y) => y.id === r.horseId);
                            const o = db.users.find((u) => u.id === r.ownerId);
                            return (
                              <Pressable
                                key={r.id}
                                onPress={() => router.push(`/request?id=${r.id}`)}
                                style={({ pressed }) => [
                                  {
                                    paddingVertical: 10,
                                    paddingLeft: space.md,
                                    borderTopWidth: 0.5,
                                    borderTopColor: colors.stone,
                                  },
                                  pressed && { opacity: 0.6 },
                                ]}
                              >
                                <Row style={{ justifyContent: 'space-between' }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink }}>
                                      {h?.name ?? 'Horse'} · {r.quantity ?? 1} × {money(s.price)}
                                    </Text>
                                    <Small>
                                      {[formatDate(r.date), o?.name, r.status === 'Requested' ? 'Waiting to accept' : r.status]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </Small>
                                  </View>
                                  <Icon name="chevron-right" size={16} color={colors.faint} />
                                </Row>
                              </Pressable>
                            );
                          })}
                      </View>
                    );
                  })}
                </View>
              ))}
              <Row style={{ justifyContent: 'space-between', paddingVertical: 14 }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>Total</Text>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>{money(askedTotal)}</Text>
              </Row>
            </Card>
          )}
        </Section>
        <Button variant="secondary" icon="download" label="Export as spreadsheet (CSV)" onPress={exportCsv} />
        <Spacer h={space.xl} />
      </Screen>
    </>
  );
}

export default only(['yard'], Reports);
