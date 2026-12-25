import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { FrontDoor } from '@/components/FrontDoor';
import { Body, Button, Field, Notice, Screen, Section, Segmented } from '@/components/ui';
import { useStore } from '@/data/store';
import { space } from '@/theme';

/**
 * Join a yard with its code, or set up a new one. For new accounts with no yard yet, and anyone adding another yard.
 * An invite link fills in the code: /join?code=…
 */
export default function Join() {
  const { account, me, joinYard, createYard, signOut } = useStore();
  const invite = (useLocalSearchParams<{ code?: string }>().code ?? '').trim().toUpperCase();
  const [way, setWay] = useState<'join' | 'run'>('join');
  const [code, setCode] = useState(invite);
  const [yardName, setYardName] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (step: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await step();
    } finally {
      setBusy(false);
    }
  };

  const join = () =>
    run(async () => {
      const r = await joinYard(code);
      setProblem(r.problem ?? '');
      // New horse owners go straight to setting up their horse; staff to the yard.
      if (!r.problem) router.replace(r.role === 'staff' ? '/yard' : '/setup/horse');
    });

  const setUp = () =>
    run(async () => {
      if (!yardName.trim()) return setProblem('Add the name of your yard.');
      const p = await createYard(yardName);
      setProblem(p ?? '');
      if (!p) router.replace('/setup/yard');
    });

  const name = account?.name.split(' ')[0] ?? '';
  const form = (
    <>
      <Segmented
        label="Join a yard or set one up"
        options={[
          { key: 'join', label: 'I have a code' },
          { key: 'run', label: 'I run a yard' },
        ]}
        value={way}
        onChange={(w) => {
          setWay(w);
          setProblem('');
        }}
      />
      {way === 'join' ? (
        <>
          <Field
            label="Yard code"
            hint="Your yard gives you this. Yard staff: use the staff code from your invite."
            autoCapitalize="characters"
            autoCorrect={false}
            value={code}
            onChangeText={(v) => {
              setCode(v);
              setProblem('');
            }}
            onSubmitEditing={join}
            placeholder="e.g. WILLOWBROOK"
          />
          {!!problem && <Notice icon="alert-circle" tone="rose" title={problem} />}
          <Button busy={busy} label="Join the yard" onPress={join} />
        </>
      ) : (
        <>
          <Field
            label="Your yard’s name"
            hint="It gets its own code to share with your horse owners."
            value={yardName}
            onChangeText={(v) => {
              setYardName(v);
              setProblem('');
            }}
            onSubmitEditing={setUp}
            placeholder="e.g. Oakfield Livery"
          />
          {!!problem && <Notice icon="alert-circle" tone="rose" title={problem} />}
          <Button busy={busy} label="Set up my yard" onPress={setUp} />
        </>
      )}
    </>
  );

  // Already at a yard: this is adding another, so it's an ordinary page.
  if (me)
    return (
      <Screen>
        <Section title="Add another yard">
          <Body muted style={{ marginBottom: space.lg }}>
            Keeping a horse somewhere else too? Join with that yard’s code, then swap between your yards from Settings.
          </Body>
          <View style={{ maxWidth: 460 }}>{form}</View>
        </Section>
      </Screen>
    );

  return (
    <FrontDoor
      title={name ? `Hi ${name}` : 'Join a yard'}
      note="Your account is ready. Now join your yard, or set up your own."
      back={false}
    >
      {form}
      <Button
        variant="ghost"
        label="Log out"
        onPress={() => {
          signOut();
          router.replace('/');
        }}
        style={{ marginTop: space.md }}
      />
    </FrontDoor>
  );
}
