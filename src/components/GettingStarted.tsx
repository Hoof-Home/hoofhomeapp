import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { inviteOwners } from '@/data/invites';
import { useStore } from '@/data/store';
import type { DB } from '@/data/types';
import { barnsOf } from '@/data/util';
import { colors, space, tabular } from '@/theme';

import { type Press, eased } from './press';
import { Button, Card, Heading, Icon, LinkText, Notice, Row, Small, Tick, styles } from './ui';

/** The steps of setting up a yard that matter most, by their number in app/setup/yard.tsx, and whether each looks done. */
function setupSteps(db: DB) {
  const pay = db.yard.payment;
  const barns = barnsOf(db);
  // A new yard starts with one barn of ten stables, so that alone doesn't count as done.
  const untouched = barns.length === 1 && barns[0] === 'Main Barn' && db.stables.length === 10;
  const people = (role: 'owner' | 'staff') => db.users.filter((u) => u.role === role).length;
  return [
    { step: 0, title: 'Your yard’s details', done: !!db.yard.address.trim() },
    {
      step: 1,
      title: 'Barns and stables',
      note: `${barns.length} barn${barns.length === 1 ? '' : 's'}, ${db.stables.length} stables so far`,
      done: !untouched || db.horses.some((h) => h.stableId),
    },
    { step: 2, title: 'How owners pay you', done: !!(pay?.accountNumber || pay?.cardLink) },
    { step: 5, title: 'Invite your horse owners', note: 'They add their own horses', done: people('owner') > 0 },
    { step: 4, title: 'Invite your staff', note: 'Free, and only if you have any', done: people('staff') > 0 },
  ];
}

/** On Today for a new yard: what's left to do before it's ready, a tap to each, and how far through they are. */
export function GettingStarted() {
  const { db, mutate } = useStore();
  if (db.yard.setupDone !== false) {
    if (db.users.some((u) => u.role === 'owner') || db.horses.length) return null;
    return (
      <Notice
        icon="send"
        tone="forest"
        title="Invite your horse owners"
        text={`They join with your code, ${db.yard.code}, and add their own horses. You don’t have to type a thing.`}
        action="Send the invite"
        onPress={() => inviteOwners(db)}
      />
    );
  }
  const steps = setupSteps(db);
  const done = steps.filter((s) => s.done).length;
  return (
    <Card style={{ marginBottom: space.xl }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Heading style={{ flex: 1 }}>Get your yard ready</Heading>
        <Small style={tabular}>
          {done} of {steps.length}
        </Small>
      </Row>
      <View
        style={{ height: 6, borderRadius: 3, backgroundColor: colors.oat, marginTop: 10, marginBottom: 6, overflow: 'hidden' }}
      >
        <View style={{ height: 6, borderRadius: 3, width: `${(done / steps.length) * 100}%`, backgroundColor: colors.forest }} />
      </View>
      {steps.map((s) => (
        <Pressable
          key={s.step}
          onPress={() => router.push({ pathname: '/setup/yard', params: { step: s.step, one: 1 } })}
          accessibilityRole="link"
          accessibilityLabel={`${s.title}, ${s.done ? 'done' : 'still to do'}`}
          style={({ pressed, hovered }: Press) => [
            styles.listItem,
            eased,
            { minHeight: 52 },
            (hovered || pressed) && { backgroundColor: 'rgba(122, 74, 52, 0.05)' },
          ]}
        >
          <Tick on={s.done} size={22} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.listTitle, s.done && { color: colors.muted }]}>{s.title}</Text>
            {!!s.note && !s.done && <Small>{s.note}</Small>}
          </View>
          <Icon name="chevron-right" color={colors.faint} />
        </Pressable>
      ))}
      <Row style={{ justifyContent: 'space-between', marginTop: space.sm }}>
        <Button
          small
          icon="arrow-right"
          label={done ? 'Carry on' : 'Start'}
          onPress={() => router.push({ pathname: '/setup/yard', params: { step: steps.find((s) => !s.done)?.step ?? 0 } })}
        />
        <LinkText
          label="Hide this list"
          onPress={() =>
            mutate((d) => {
              d.yard.setupDone = true;
            })
          }
        />
      </Row>
    </Card>
  );
}
