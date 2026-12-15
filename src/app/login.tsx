import { Redirect, router } from 'expo-router';
import React, { useState } from 'react';

import { Body, Button, Card, Field, Screen, Section, Small, Spacer } from '@/components/ui';
import { DEMO_PASSWORD } from '@/data/auth';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';
import { colors, space } from '@/theme';

/** Log in with email and password, or set a new password if it's forgotten. */
export default function LogIn() {
  const { me, account, logIn, resetPassword } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgot, setForgot] = useState(false);
  const [next, setNext] = useState('');
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  if (me) return <Redirect href={homeFor(me.role)} />;
  if (account) return <Redirect href="/join" />;

  const submit = () => {
    setNote('');
    const r = logIn(email, password);
    setProblem(r.problem ?? '');
    if (r.problem) return;
    router.replace(r.role ? homeFor(r.role) : '/join');
  };

  const reset = () => {
    const p = resetPassword(email, next);
    setProblem(p ?? '');
    if (p) return;
    setForgot(false);
    setPassword('');
    setNext('');
    setNote('Password changed. Log in with your new password.');
  };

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
        {forgot ? (
          <Field
            label="New password"
            hint="At least 8 characters."
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={next}
            onChangeText={setNext}
          />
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
          <Button label="Set new password" onPress={reset} />
          <Spacer h={space.sm} />
          <Button variant="ghost" label="Back to log in" onPress={() => (setForgot(false), setProblem(''))} />
          <Spacer h={space.md} />
          <Small style={{ textAlign: 'center' }}>
            Demo: the new password is set straight away. Once the app has a server, we'll email you a link instead.
          </Small>
        </>
      ) : (
        <>
          <Button icon="log-in" label="Log in" onPress={submit} />
          <Spacer h={space.sm} />
          <Button variant="ghost" label="Forgot password?" onPress={() => (setForgot(true), setProblem(''), setNote(''))} />
          <Button variant="ghost" label="New here? Create an account" onPress={() => router.replace('/signup')} />
          <Spacer h={space.md} />
          <Small style={{ textAlign: 'center' }}>Sample accounts use the password {DEMO_PASSWORD}.</Small>
        </>
      )}
    </Screen>
  );
}
