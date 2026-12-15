import { router } from 'expo-router';
import React, { useState } from 'react';

import { Body, Button, Card, Field, Screen, Section, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import { joinTarget } from '@/data/yards';
import { homeFor } from '@/data/util';
import { colors, space } from '@/theme';

/** Join a yard with its code, or set up a new one. For new accounts with no yard yet, and anyone adding another yard. */
export default function Join() {
  const { account, myYards, joinYard, createYard, signOut, yards, accounts } = useStore();
  const [code, setCode] = useState('');
  const [yardName, setYardName] = useState('');
  const [problem, setProblem] = useState('');

  const join = () => {
    const role = joinTarget({ yards, accounts }, code)?.role;
    const p = joinYard(code);
    setProblem(p ?? '');
    // New horse owners go straight to setting up their horse; staff to the yard.
    if (!p) router.replace(role === 'staff' ? '/yard' : '/setup/horse');
  };

  return (
    <Screen>
      <Body>
        {myYards.length
          ? `Hi ${account?.name.split(' ')[0] ?? ''}. Keeping a horse at another yard too? Add it with that yard's code.`
          : `Hi ${account?.name.split(' ')[0] ?? ''}. Enter the code your yard owner gave you to see your yard.`}
      </Body>
      <Spacer h={space.lg} />
      <Section title="Join with a code">
        <Field
          label="Yard code"
          hint="It's not case sensitive."
          autoCapitalize="characters"
          autoCorrect={false}
          value={code}
          onChangeText={setCode}
          placeholder="e.g. WILLOWBROOK"
        />
        {!!problem && (
          <Card tone="rose" style={{ marginBottom: space.md }}>
            <Body style={{ color: colors.rose }}>{problem}</Body>
          </Card>
        )}
        <Button label="Join yard" onPress={join} />
      </Section>
      <Section title="Run a yard?">
        <Small style={{ marginBottom: space.md }}>
          Set up your own yard. It gets its own code to share with your horse owners.
        </Small>
        <Field label="Yard name" value={yardName} onChangeText={setYardName} placeholder="e.g. Oakfield Livery" />
        <Button
          variant="secondary"
          label="Set up my yard"
          onPress={() => {
            if (!yardName.trim()) return setProblem('Add the name of your yard.');
            createYard(yardName);
            router.replace('/setup/yard');
          }}
        />
      </Section>
      {!myYards.length && (
        <Button
          variant="ghost"
          label="Sign out"
          onPress={() => {
            signOut();
            router.replace('/');
          }}
        />
      )}
    </Screen>
  );
}
