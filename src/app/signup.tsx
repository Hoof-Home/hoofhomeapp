import { Redirect, router } from 'expo-router';
import React, { useState } from 'react';

import { Body, Button, Card, Chips, Field, Screen, Section, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';
import { joinTarget } from '@/data/yards';
import { colors, space } from '@/theme';

const KINDS = ['I keep a horse at a yard', 'I run a yard'] as const;
type Kind = (typeof KINDS)[number];

/** Make an account, then join a yard with its code, or set up a new yard. */
export default function SignUp() {
  const { me, account, signUp, yards, accounts } = useStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [kind, setKind] = useState<Kind>(KINDS[0]);
  const [code, setCode] = useState('');
  const [yardName, setYardName] = useState('');
  const [problem, setProblem] = useState('');
  if (me) return <Redirect href={homeFor(me.role)} />;
  if (account) return <Redirect href="/join" />;

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const owner = kind === KINDS[0];

  const submit = () => {
    const role = code.trim() ? joinTarget({ yards, accounts }, code)?.role : undefined;
    const p = signUp(form, owner ? (code.trim() ? { code } : { later: true }) : { yardName });
    setProblem(p ?? '');
    if (p) return;
    // Next: set up the new yard, or the new owner's horse. Staff go straight to the yard.
    if (!owner) router.replace('/setup/yard');
    else if (!code.trim()) router.replace('/join');
    else router.replace(role === 'staff' ? '/yard' : '/setup/horse');
  };

  return (
    <Screen>
      <Section title="About you">
        <Field label="Name" value={form.name} onChangeText={set('name')} autoComplete="name" />
        <Field
          label="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={form.email}
          onChangeText={set('email')}
        />
        <Field label="Mobile" keyboardType="phone-pad" value={form.phone} onChangeText={set('phone')} />
        <Field
          label="Password"
          hint="At least 8 characters."
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={form.password}
          onChangeText={set('password')}
        />
      </Section>
      <Section title="Your yard">
        <Chips options={KINDS} value={kind} onChange={setKind} />
        {owner ? (
          <>
            <Field
              label="Yard code"
              hint="Your yard owner gives you this. Staff: use the staff code from your invite. Not case sensitive."
              autoCapitalize="characters"
              autoCorrect={false}
              value={code}
              onChangeText={setCode}
              placeholder="e.g. WILLOWBROOK"
            />
            <Small>No code yet? Leave it blank and add it once your yard owner sends it.</Small>
          </>
        ) : (
          <>
            <Field label="Yard name" value={yardName} onChangeText={setYardName} placeholder="e.g. Oakfield Livery" />
            <Small>
              Your yard starts with one barn of ten stables and the usual price list, and gets its own code to share with horse
              owners. You can change all of it in settings.
            </Small>
          </>
        )}
      </Section>
      {!!problem && (
        <Card tone="rose" style={{ marginBottom: space.md }}>
          <Body style={{ color: colors.rose }}>{problem}</Body>
        </Card>
      )}
      <Button label={owner ? 'Create account' : 'Create account and yard'} onPress={submit} />
      <Spacer h={space.md} />
      <Button variant="ghost" label="Already have an account? Log in" onPress={() => router.replace('/login')} />
      <Spacer h={space.sm} />
      <Small style={{ textAlign: 'center' }}>Demo: accounts are saved on this device until the app has a server.</Small>
    </Screen>
  );
}
