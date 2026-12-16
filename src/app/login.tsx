import { type Href, Redirect, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Body, Button, Card, Field, Screen, Section, Small, Spacer } from '@/components/ui';
import { DEMO_PASSWORD } from '@/data/auth';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';
import { colors, space } from '@/theme';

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
    <Screen>
      <Section title={forgot ? 'Reset your password' : 'Welcome back'}>
        <Field
          label="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        {forgot && sent && (
          <Field
            label="Code from the email"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            value={code}
            onChangeText={setCode}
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
              onChangeText={setNext}
            />
          )
        ) : (
          <Field
            label="Password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
          />
        )}
      </Section>
      {!!problem && (
        <Card tone="rose" style={{ marginBottom: space.md }}>
          <Body style={{ color: colors.rose }}>{problem}</Body>
        </Card>
      )}
      {!!note && (
        <Card tone="moss" style={{ marginBottom: space.md }}>
          <Body>{note}</Body>
        </Card>
      )}
      {forgot ? (
        <>
          {askingForCode ? (
            <Button label={busy ? 'Sending…' : 'Email me a code'} onPress={sendCode} />
          ) : (
            <Button label={busy ? 'Saving…' : 'Set new password'} onPress={reset} />
          )}
          <Spacer h={space.sm} />
          {server && sent && <Button variant="ghost" label="Send the code again" onPress={sendCode} />}
          <Button variant="ghost" label="Back to log in" onPress={back} />
          {!server && (
            <>
              <Spacer h={space.md} />
              <Small style={{ textAlign: 'center' }}>Demo: the new password is set straight away.</Small>
            </>
          )}
        </>
      ) : (
        <>
          <Button icon="log-in" label={busy ? 'Logging in…' : 'Log in'} onPress={submit} />
          <Spacer h={space.sm} />
          <Button variant="ghost" label="Forgot password?" onPress={() => (setForgot(true), setProblem(''), setNote(''))} />
          <Button variant="ghost" label="New here? Create an account" onPress={() => router.replace('/signup')} />
          {!server && (
            <>
              <Spacer h={space.md} />
              <Small style={{ textAlign: 'center' }}>Sample accounts use the password {DEMO_PASSWORD}.</Small>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
