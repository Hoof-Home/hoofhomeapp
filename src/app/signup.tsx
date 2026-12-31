import { type Href, Redirect, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { FrontDoor } from '@/components/FrontDoor';
import { type Press, eased } from '@/components/press';
import { Button, Card, Field, Icon, IconBadge, type IconName, LinkText, Notice, Row, Small, Strong } from '@/components/ui';
import { tellMyYard } from '@/data/invites';
import { afterSignIn } from '@/data/nav';
import { SHOWS_PRICE, signUpWords } from '@/data/plan';
import { useStore } from '@/data/store';
import type { Role } from '@/data/types';
import { homeFor } from '@/data/util';
import { normalizeCode } from '@/data/yards';
import { colors, fonts, radius, space } from '@/theme';

const KINDS: { key: Role; icon: IconName; title: string; text: string }[] = [
  { key: 'yard', icon: 'barn', title: 'I run a yard', text: 'Set up your yard and invite everyone' },
  { key: 'owner', icon: 'horse', title: 'I keep a horse at a yard', text: 'Join with your yard’s code' },
  { key: 'staff', icon: 'users', title: 'I work at a yard', text: 'Join with your staff code' },
];

/** Make an account, then join a yard with its code, or set up a new yard. An invite link fills in the code: /signup?code=… */
export default function SignUp() {
  const { me, account, db, backend, signUp } = useStore();
  const invite = (useLocalSearchParams<{ code?: string }>().code ?? '').trim().toUpperCase();
  const [kind, setKind] = useState<Role | undefined>(invite ? (invite.startsWith('STAFF-') ? 'staff' : 'owner') : undefined);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [code, setCode] = useState(invite);
  const [yardName, setYardName] = useState('');
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<Href>();
  // While signing in, this screen chooses where to go next; the redirects are for arriving here already signed in.
  const signingIn = busy || !!leaving;
  // Someone who already has an account and opens an invite is adding another yard, unless it's the one they're in.
  const another = !!invite && invite !== db.yard.code && invite !== db.yard.staffCode;
  if (me && !signingIn && !another) return <Redirect href={homeFor(me.role)} />;
  if (account && !signingIn) return <Redirect href={invite ? { pathname: '/join', params: { code: invite } } : '/join'} />;

  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setProblem('');
  };

  // What's wrong with each box, shown under it once they've tried to go on, and gone as soon as it's right.
  const wrong = {
    yardName: kind === 'yard' && !yardName.trim() ? 'Add the name of your yard.' : '',
    code:
      kind !== 'staff' || normalizeCode(code).startsWith('STAFF-')
        ? ''
        : code.trim()
          ? 'Staff codes start with STAFF-. If yours doesn’t, it may be the one for horse owners: ask your yard for the staff code.'
          : 'Add the staff code from your invite.',
    name: form.name.trim() ? '' : 'Add your name.',
    email: /^\S+@\S+\.\S+$/.test(form.email.trim()) ? '' : 'Add an email address, like name@example.com.',
    password: form.password.length >= 8 ? '' : 'Use at least 8 characters.',
  };
  const show = (k: keyof typeof wrong) => (tried && wrong[k]) || undefined;

  const submit = async () => {
    if (busy) return;
    setTried(true);
    if (!kind || Object.values(wrong).some(Boolean)) return;
    setBusy(true);
    try {
      const r = await signUp(form, kind === 'yard' ? { yardName } : code.trim() ? { code } : { later: true });
      setProblem(r.problem ?? '');
      if (r.problem) return;
      if (r.notice) return setSent(r.notice); // They confirm their email first.
      // Next: set up the new yard, or the new owner's horse. Staff go straight to the yard.
      const to: Href = r.role === 'yard' ? '/setup/yard' : r.role === 'owner' ? '/setup/horse' : afterSignIn(r);
      setLeaving(to);
      router.replace(to);
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <FrontDoor title="Check your email" back={false}>
        <Card style={{ alignItems: 'center', paddingVertical: 32, gap: space.md }}>
          <IconBadge name="mail" size={64} />
          <Strong style={{ textAlign: 'center', marginTop: 4 }}>{form.email.trim()}</Strong>
          <Small style={{ textAlign: 'center', fontSize: 14.5, lineHeight: 22 }}>{sent}</Small>
        </Card>
        <Button label="Go to log in" onPress={() => router.replace('/login')} style={{ marginTop: space.lg }} />
        <Small style={{ textAlign: 'center', marginTop: space.md }}>Nothing there? Have a look in your junk folder.</Small>
      </FrontDoor>
    );

  const policy = (doc: 'privacy' | 'terms', label: string) => (
    <Text
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/policy', params: { doc } })}
      style={{ fontFamily: fonts.sansMedium, color: colors.forest, textDecorationLine: 'underline' }}
    >
      {label}
    </Text>
  );

  return (
    <FrontDoor
      title={invite ? 'Join your yard' : 'Create your account'}
      note={invite ? `Your code, ${invite}, is filled in. Just add your details.` : undefined}
    >
      {!invite && (
        <View accessibilityRole="radiogroup" accessibilityLabel="Which are you?" style={{ gap: 8, marginBottom: 24 }}>
          {KINDS.map((k) => {
            const on = k.key === kind;
            return (
              <Pressable
                key={k.key}
                onPress={() => {
                  setKind(k.key);
                  setTried(false);
                  setProblem('');
                }}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={`${k.title}. ${k.text}`}
                style={({ pressed, hovered }: Press) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: on ? colors.forest : colors.line,
                    backgroundColor: on ? colors.moss : colors.paper,
                  },
                  eased,
                  hovered && !on && { borderColor: colors.taupe },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <IconBadge name={k.icon} tone={on ? 'forest' : 'moss'} size={40} />
                <View style={{ flex: 1 }}>
                  <Strong>{k.title}</Strong>
                  <Small>{k.text}</Small>
                </View>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    borderWidth: 1.5,
                    borderColor: on ? colors.forest : colors.taupe,
                    backgroundColor: on ? colors.forest : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {on && <Icon name="check" size={14} color={colors.cream} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* The rest waits until they've said which they are, so nobody fills in the wrong form. */}
      {!!kind && (
        <>
          {kind === 'yard' ? (
            <Field
              label="Your yard’s name"
              value={yardName}
              onChangeText={setYardName}
              placeholder="e.g. Oakfield Livery"
              problem={show('yardName')}
            />
          ) : (
            <>
              <Field
                label={kind === 'staff' ? 'Staff code' : 'Yard code'}
                hint={
                  kind === 'staff'
                    ? 'It’s in the invite from your yard.'
                    : 'Your yard gives you this. No code yet? Leave it blank and add it later.'
                }
                autoCapitalize="characters"
                autoCorrect={false}
                value={code}
                onChangeText={(v) => {
                  setCode(v);
                  setProblem('');
                }}
                placeholder={kind === 'staff' ? 'e.g. STAFF-482915' : 'e.g. WILLOWBROOK'}
                problem={show('code')}
              />
              {kind === 'owner' && !code.trim() && (
                <Row
                  gap={space.md}
                  style={{
                    backgroundColor: colors.saddleSoft,
                    borderRadius: radius.sm,
                    padding: 14,
                    marginTop: -4,
                    marginBottom: 20,
                  }}
                >
                  <Small style={{ flex: 1, color: colors.ink }}>Yard not using Hoof & Home yet?</Small>
                  <LinkText icon="send" label="Tell them about it" onPress={tellMyYard} />
                </Row>
              )}
            </>
          )}
          <Field
            label="Your name"
            value={form.name}
            onChangeText={set('name')}
            autoComplete="name"
            autoCapitalize="words"
            problem={show('name')}
          />
          <Field
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            value={form.email}
            onChangeText={set('email')}
            problem={show('email')}
          />
          {/* Horse owners are asked for their number with their horse's details, as the emergency contact. */}
          {kind !== 'owner' && (
            <Field
              label="Mobile"
              optional
              keyboardType="phone-pad"
              autoComplete="tel"
              value={form.phone}
              onChangeText={set('phone')}
            />
          )}
          <Field
            label="Password"
            hint="At least 8 characters."
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={form.password}
            onChangeText={set('password')}
            onSubmitEditing={submit}
            problem={show('password')}
          />
          {!!problem && <Notice icon="alert-circle" tone="rose" title="That didn’t work" text={problem} />}
          {kind === 'yard' && SHOWS_PRICE && (
            <Small style={{ textAlign: 'center', marginBottom: space.md, color: colors.ink }}>{signUpWords()}</Small>
          )}
          <Button busy={busy} label={kind === 'yard' ? 'Create my yard' : 'Create my account'} onPress={submit} />
          <Small style={{ textAlign: 'center', marginTop: space.md }}>
            By going on you agree to our {policy('terms', 'terms of use')}. Our {policy('privacy', 'privacy policy')} explains how
            we look after your information.
          </Small>
          {backend === 'demo' && (
            <Small style={{ textAlign: 'center', marginTop: space.sm }}>
              This is the demo: accounts are saved on this device.
            </Small>
          )}
        </>
      )}
      <Button
        variant="ghost"
        label="Already have an account? Log in"
        onPress={() => router.replace('/login')}
        style={{ marginTop: space.sm }}
      />
    </FrontDoor>
  );
}
