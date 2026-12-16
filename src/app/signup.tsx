import { type Href, Redirect, router } from 'expo-router';
import React, { useState } from 'react';

import { PolicyLinks } from '@/components/PolicyLinks';
import { Body, Button, Card, Chips, Field, Screen, Section, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';
import { colors, space } from '@/theme';

const KINDS = ['I keep a horse at a yard', 'I run a yard'] as const;
type Kind = (typeof KINDS)[number];

/** Make an account, then join a yard with its code, or set up a new yard. */
export default function SignUp() {
  const { me, account, backend, signUp } = useStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [kind, setKind] = useState<Kind>(KINDS[0]);
  const [code, setCode] = useState('');
  const [yardName, setYardName] = useState('');
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<Href>();
  // While signing in, this screen chooses where to go next; the redirects are for arriving here already signed in.
  const signingIn = busy || !!leaving;
  if (me && !signingIn) return <Redirect href={homeFor(me.role)} />;
  if (account && !signingIn) return <Redirect href="/join" />;

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const owner = kind === KINDS[0];

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await signUp(form, owner ? (code.trim() ? { code } : { later: true }) : { yardName });
      setProblem(r.problem ?? '');
      setNote(r.notice ?? '');
      if (r.problem) return;
      if (r.notice) return; // e.g. "confirm your email first"
      // Next: set up the new yard, or the new owner's horse. Staff go straight to the yard.
      const to: Href =
        r.role === 'yard' ? '/setup/yard' : r.role === 'staff' ? '/yard' : r.role === 'owner' ? '/setup/horse' : '/join';
      setLeaving(to);
      router.replace(to);
    } finally {
      setBusy(false);
    }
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
      {!!note && (
        <Card tone="moss" style={{ marginBottom: space.md }}>
          <Body>{note}</Body>
        </Card>
      )}
      {!!problem && (
        <Card tone="rose" style={{ marginBottom: space.md }}>
          <Body style={{ color: colors.rose }}>{problem}</Body>
        </Card>
      )}
      <Button label={busy ? 'Creating…' : owner ? 'Create account' : 'Create account and yard'} onPress={submit} />
      <Small style={{ textAlign: 'center', marginTop: space.sm }}>
        By creating an account you agree to our terms of use, and we&apos;ll look after your information as our privacy
        policy explains.
      </Small>
      <PolicyLinks />
      <Button variant="ghost" label="Already have an account? Log in" onPress={() => router.replace('/login')} />
      {backend === 'demo' && (
        <>
          <Spacer h={space.sm} />
          <Small style={{ textAlign: 'center' }}>Demo: accounts are saved on this device until the app has a server.</Small>
        </>
      )}
    </Screen>
  );
}
