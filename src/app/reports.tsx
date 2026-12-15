import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Button, Card, Chips, Icon, Row, Screen, Section, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import { BEDDINGS, FORAGES } from '@/data/types';
import type { Horse } from '@/data/types';
import { barnsOf, horseBarn } from '@/data/util';
import { colors, fonts, space } from '@/theme';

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
          How many horses you have, and how many are on each feed and bedding. Tap one to see the horses. Use it to plan hay,
          haylage and bedding orders.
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
        <Button variant="secondary" icon="download" label="Export as spreadsheet (CSV)" onPress={exportCsv} />
        <Spacer h={space.xl} />
      </Screen>
    </>
  );
}

export default only(['yard'], Reports);
