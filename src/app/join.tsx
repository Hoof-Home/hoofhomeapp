import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { FrontDoor } from '@/components/FrontDoor';
import { toast } from '@/components/Toast';
import { Body, Button, Field, Notice, Screen, Section, Segmented } from '@/components/ui';
import { readInvites } from '@/data/lastSeen';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';
import { space } from '@/theme';

/**
 * Join a yard with its code, or set up a new one. For new accounts with no yard yet, and anyone adding another yard.
 * An invite link fills in the code: /join?code=… After signing up with a code that isn't any yard's, it comes with
 * `wrong` too, to say so.
 */
export default function Join() {
  const { account, me, db, myYards, joinYard, createYard, switchYard, signOut } = useStore();
  const params = useLocalSearchParams<{ code?: string; wrong?: string }>();
  const invite = (params.code ?? '').trim().toUpperCase();
  const [way, setWay] = useState<'join' | 'run'>('join');
  const [code, setCode] = useState(invite);
  const [yardName, setYardName] = useState('');
  const [problem, setProblem] = useState(params.wrong ? 'No yard has that code. Check it with your yard, then try again.' : '');
  const [busy, setBusy] = useState(false);

  // People tap an old invite to get back to the app. If it's for a yard they're in, that's where it takes them.
  const [invites, setInvites] = useState<Record<string, string>>();
  useEffect(() => void readInvites().then(setInvites), []);
  const theirs = invites && myYards.find((y) => y.id === invites[invite]);
  const [there, role] = [theirs?.id, theirs?.role];
  useEffect(() => {
    if (!there || !role) return;
    if (there !== db.yard.id) switchYard(there);
    router.replace(homeFor(role));
    // Only when it's first known: not again once the yard has changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [there, role]);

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
      if (r.problem) return;
      if (r.already) toast('You’ve already joined this yard, so here it is');
      // New horse owners go straight to setting up their horse; everyone else to the yard.
      router.replace(r.role === 'owner' && !r.already ? '/setup/horse' : homeFor(r.role ?? 'owner'));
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

  if (me && invite && (!invites || theirs)) return null;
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
