import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { useMe, useStore } from '@/data/store';
import type { Horse, TurnoutTime } from '@/data/types';
import { uid } from '@/data/util';
import { colors, space } from '@/theme';

import { MoreMenu } from './MoreMenu';
import { MoveHorse } from './MoveHorse';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import {
  Button,
  Card,
  Empty,
  Field,
  Heading,
  HorseAvatar,
  IconButton,
  LinkText,
  ListItem,
  Pill,
  Row,
  Section,
  Segmented,
  Small,
  matches,
} from './ui';

/** Winter runs November to March; the rest of the year uses the summer routine. */
const seasonNow = (): 'Winter' | 'Summer' => {
  const m = new Date().getMonth() + 1;
  return m >= 11 || m <= 3 ? 'Winter' : 'Summer';
};
const TIME_ORDER: Record<string, number> = { Day: 0, 'Day & night': 1, Night: 2, 'Kept in': 3 };

/** The turnout plan: each field with the horses that go in it and when, for winter or summer; and anyone without a field. */
export function Turnout({ q }: { q: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  // The yard owner moves horses between fields. Staff can add a field, or rest one.
  const yardOwner = me.role === 'yard';
  const [season, setSeason] = useState<'Winter' | 'Summer'>(seasonNow());
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<string | undefined>();
  const [name, setName] = useState('');
  const timeOf = (h: Horse): TurnoutTime | undefined => (season === 'Winter' ? h.turnoutWinter : h.turnoutSummer);
  const shown = db.horses.filter((h) => matches(q, h.name, h.stableName));
  const byTime = (a: Horse, b: Horse) =>
    (TIME_ORDER[timeOf(a) ?? ''] ?? 9) - (TIME_ORDER[timeOf(b) ?? ''] ?? 9) || a.name.localeCompare(b.name);
  const noField = shown.filter((h) => !db.paddocks.some((p) => p.id === h.paddockId)).sort(byTime);
  const keptIn = shown.filter((h) => timeOf(h) === 'Kept in').length;
  const closeAdd = () => {
    setName('');
    setAdding(false);
  };
  const add = () => {
    if (!name.trim()) return;
    mutate((d) => {
      d.paddocks.push({ id: uid('p'), name: name.trim(), notes: '', resting: false });
    });
    toast(`${name.trim()} added`);
    closeAdd();
  };
  const rest = (id: string, resting: boolean) =>
    mutate((d) => {
      const p = d.paddocks.find((x) => x.id === id);
      if (p) p.resting = resting;
    });

  const horseRow = (h: Horse, last: boolean) => {
    const t = timeOf(h);
    return (
      <ListItem
        key={h.id}
        last={last}
        title={h.name}
        subtitle={db.stables.find((s) => s.id === h.stableId)?.name}
        note={h.underVetCare ? 'Under vet care' : undefined}
        alarm
        left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={48} />}
        right={<Pill tone={t === 'Kept in' ? 'saddle' : t ? 'moss' : 'oat'} label={t ?? 'Not set'} />}
        onPress={() => router.push(`/horse/${h.id}`)}
        side={
          yardOwner && (
            <IconButton name="move" size={19} color={colors.muted} label={`Move ${h.name}`} onPress={() => setMoving(h.id)} />
          )
        }
      />
    );
  };

  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.md }} gap={space.md}>
        <Segmented
          label="Season"
          value={season}
          onChange={setSeason}
          options={[
            { key: 'Winter', label: 'Winter' },
            { key: 'Summer', label: 'Summer' },
          ]}
          style={{ width: 190, marginBottom: 0 }}
        />
        <LinkText icon="plus" label="Add a field" onPress={() => setAdding(true)} />
      </Row>
      <Small style={{ marginBottom: space.xl }}>
        {season === seasonNow() ? `The ${season.toLowerCase()} routine, running now.` : `The ${season.toLowerCase()} routine.`}
        {keptIn ? ` ${keptIn} kept in.` : ''}
        {yardOwner ? ' Change a horse’s times on its page.' : ''}
      </Small>
      {!db.paddocks.length && (
        <Empty
          icon="field"
          text="Add your fields to plan who goes where."
          action={{ label: 'Add a field', icon: 'plus', onPress: () => setAdding(true) }}
        />
      )}
      {db.paddocks.map((p) => {
        const horses = shown.filter((h) => h.paddockId === p.id).sort(byTime);
        if (q.trim() && !horses.length) return null;
        const out = horses.filter((h) => timeOf(h) && timeOf(h) !== 'Kept in').length;
        return (
          <View key={p.id} style={{ marginBottom: 32 }}>
            <Row style={{ justifyContent: 'space-between' }} gap={space.md}>
              <View style={{ flex: 1 }}>
                <Heading>{p.name}</Heading>
                {!!p.notes && <Small>{p.notes}</Small>}
              </View>
              {p.resting ? <Pill tone="saddle" label="Resting" /> : <Pill tone="moss" label={`${out} out`} />}
              <MoreMenu
                title={p.name}
                label={`More for ${p.name}`}
                items={[
                  p.resting
                    ? {
                        icon: 'field',
                        label: 'Put it back in use',
                        onPress: () => {
                          rest(p.id, false);
                          toast(`${p.name} is back in use`, { undo: () => rest(p.id, true) });
                        },
                      }
                    : {
                        icon: 'moon',
                        label: 'Rest this field',
                        hint: 'Shows everyone it’s not in use',
                        onPress: () => {
                          rest(p.id, true);
                          toast(`${p.name} is resting`, { undo: () => rest(p.id, false) });
                        },
                      },
                  yardOwner && {
                    icon: 'edit-2',
                    label: 'Change your fields',
                    hint: 'Their names, notes, and taking one off',
                    onPress: () => router.push({ pathname: '/yard-settings', params: { tab: 'Turnout' } }),
                  },
                ]}
              />
            </Row>
            {p.resting && horses.length > 0 && (
              <Small style={{ marginTop: 2, color: colors.rose }}>Resting: these horses need another field for now.</Small>
            )}
            <Card list style={{ marginTop: 10 }}>
              {horses.map((h, i) => horseRow(h, i === horses.length - 1))}
              {!horses.length && <Small style={{ paddingVertical: space.lg }}>No horses in this field.</Small>}
            </Card>
          </View>
        );
      })}
      {noField.length > 0 && (
        <Section title="No field yet">
          <Card list>{noField.map((h, i) => horseRow(h, i === noField.length - 1))}</Card>
        </Section>
      )}
      {!!q.trim() && !shown.length && <Small>No horses match “{q.trim()}”.</Small>}
      <MoveHorse horseId={moving} onClose={() => setMoving(undefined)} />
      <Sheet
        visible={adding}
        onClose={closeAdd}
        title="Add a field"
        footer={<Button label="Add field" disabled={!name.trim()} onPress={add} />}
      >
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Bottom paddock" onSubmitEditing={add} />
      </Sheet>
    </>
  );
}
