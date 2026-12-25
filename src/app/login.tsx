import { type Href, Redirect, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { FrontDoor } from '@/components/FrontDoor';
import { Button, Field, LinkText, Notice, Small } from '@/components/ui';
import { DEMO_PASSWORD } from '@/data/auth';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';
import { space } from '@/theme';

/** Log in with email and password, or set a new password if it's forgotten. */
export default function LogIn() {
  const { me, account, backend, logIn, sendResetCode, resetPassword } = useStore();
  const server = backend === 'server';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgot, setForgot] = useState(false);
  const [next, setNext] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<Href>();
  const [problem, setProblem] = useState('');
  // Arriving from the confirm-your-email link.
  const { confirmed } = useLocalSearchParams<{ confirmed?: string }>();
  const [note, setNote] = useState(confirmed ? 'Your email is confirmed. Log in to carry on.' : '');
  // While signing in, this screen chooses where to go next; the redirects are for arriving here already signed in.
  const signingIn = busy || !!leaving;
  if (me && !signingIn) return <Redirect href={homeFor(me.role)} />;
  if (account && !signingIn) return <Redirect href="/join" />;

  const leave = (to: Href) => {
    setLeaving(to);
    router.replace(to);
  };

  const run = async (step: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await step();
    } finally {
      setBusy(false);
    }
  };

  // Typing again clears what was wrong.
  const typing = (set: (v: string) => void) => (v: string) => {
    set(v);
    setProblem('');
  };

  const submit = () =>
    run(async () => {
      setNote('');
      const r = await logIn(email, password);
      setProblem(r.problem ?? '');
      if (r.problem) return;
      leave(r.role ? homeFor(r.role) : '/join');
    });

  // With the server, a forgotten password takes two steps: email a code, then enter it with the new password.
  const sendCode = () =>
    run(async () => {
      const r = await sendResetCode(email);
      setProblem(r.problem ?? '');
      setNote(r.notice ?? '');
      if (!r.problem) setSent(true);
    });

  const reset = () =>
    run(async () => {
      const r = await resetPassword(email, next, code);
      setProblem(r.problem ?? '');
      if (r.problem) return;
      if (server) {
        leave(r.role ? homeFor(r.role) : '/join');
        return;
      }
      setForgot(false);
      setPassword('');
      setNext('');
      setNote(r.notice ?? 'Password changed. Log in with your new password.');
    });

  const back = () => {
    setForgot(false);
    setSent(false);
    setCode('');
    setProblem('');
    setNote('');
  };
  const askingForCode = server && !sent;

  return (
    <FrontDoor
      title={forgot ? 'Reset your password' : 'Welcome back'}
      note={
        forgot
          ? askingForCode
            ? 'Type in your email and we’ll send you a code to set a new one.'
            : 'Choose a new password.'
          : undefined
      }
    >
      {!!note && <Notice icon="check-circle" tone="moss" title={note} />}
      <Field
        label="Email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        value={email}
        onChangeText={typing(setEmail)}
        onSubmitEditing={forgot && askingForCode ? sendCode : undefined}
      />
      {forgot && sent && (
        <Field
          label="Code from the email"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          value={code}
          onChangeText={typing(setCode)}
        />
      )}
      {forgot ? (
        askingForCode ? null : (
          <Field
            label="New password"
            hint="At least 8 characters."
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={next}
            onChangeText={typing(setNext)}
            onSubmitEditing={reset}
          />
        )
      ) : (
        <View>
          <Field
            label="Password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            value={password}
            onChangeText={typing(setPassword)}
            onSubmitEditing={submit}
          />
          {/* Beside the label, where it's looked for. */}
          <View style={{ position: 'absolute', right: 0, top: -5 }}>
            <LinkText label="Forgotten it?" onPress={() => (setForgot(true), setProblem(''), setNote(''))} />
          </View>
        </View>
      )}
      {!!problem && <Notice icon="alert-circle" tone="rose" title={problem} />}
      {forgot ? (
        <>
          <Button
            busy={busy}
            label={askingForCode ? 'Email me a code' : 'Set new password'}
            onPress={askingForCode ? sendCode : reset}
          />
          <View style={{ height: space.sm }} />
          {server && sent && <Button variant="ghost" label="Send the code again" onPress={sendCode} />}
          <Button variant="ghost" label="Back to log in" onPress={back} />
          {!server && <Small style={{ textAlign: 'center' }}>This is the demo: the new password is set straight away.</Small>}
        </>
      ) : (
        <>
          <Button busy={busy} label="Log in" onPress={submit} />
          <Button
            variant="ghost"
            label="New here? Create an account"
            onPress={() => router.replace('/signup')}
            style={{ marginTop: space.sm }}
          />
          {!server && (
            <Small style={{ textAlign: 'center', marginTop: space.sm }}>
              This is the demo: sample accounts use the password {DEMO_PASSWORD}.
            </Small>
          )}
        </>
      )}
    </FrontDoor>
  );
}
