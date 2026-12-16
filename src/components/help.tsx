import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

import { ISSUE_TYPES, TIPS, faqsFor, tipsFor } from '@/data/help';
import { sendSupportMessage } from '@/data/support';
import { useMe, useStore } from '@/data/store';
import { colors, fonts, radius, space } from '@/theme';

import { Body, Button, Card, Field, Icon, Row, Select, Small, Spacer } from './ui';

const ROLE_NAMES = { yard: 'Yard owner', staff: 'Staff', owner: 'Horse owner' } as const;

/**
 * A how-to tip that pops up the first time someone new opens a screen. Only for people with tips on
 * (everyone who signs up in the app); each tip shows once.
 */
export function Tip({ screen }: { screen: string }) {
  const { mutate } = useStore();
  const me = useMe();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const tip = TIPS[screen]?.[me.role];
  const show = focused && !!tip && !!me.tips?.on && !me.tips.seen.includes(screen);
  if (!show) return null;
  const close = (all: boolean) =>
    mutate((d) => {
      const u = d.users.find((x) => x.id === me.id);
      if (!u) return;
      const seen = u.tips?.seen ?? [];
      u.tips = { on: !all, seen: seen.includes(screen) ? seen : [...seen, screen] };
    });
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => close(false)}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(27,53,38,0.45)',
          justifyContent: 'flex-end',
          padding: space.lg,
          paddingBottom: 90,
        }}
      >
        <View
          accessibilityRole="alert"
          style={{
            backgroundColor: colors.paper,
            borderRadius: radius.lg,
            padding: space.lg,
            maxWidth: 440,
            width: '100%',
            alignSelf: 'center',
          }}
        >
          <Row gap={8} style={{ marginBottom: space.sm }}>
            <Icon name="info" size={18} color={colors.saddle} />
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 1.5, color: colors.saddle }}>TIP</Text>
          </Row>
          <Text style={{ fontFamily: fonts.serif, fontSize: 22, color: colors.ink, marginBottom: 6 }}>{tip.title}</Text>
          <Body>{tip.body}</Body>
          <Spacer h={space.lg} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Pressable onPress={() => close(true)} accessibilityRole="button" hitSlop={8}>
              <Small style={{ color: colors.muted, fontFamily: fonts.sansMedium }}>Turn tips off</Small>
            </Pressable>
            <Button small label="Got it" onPress={() => close(false)} />
          </Row>
        </View>
      </View>
    </Modal>
  );
}

/** Every tip for your role in one list, and a button to see them pop up again. */
export function HowTo() {
  const { mutate } = useStore();
  const me = useMe();
  const tips = tipsFor(me.role);
  const on = !!me.tips?.on && (me.tips.seen.length ?? 0) === 0;
  return (
    <>
      <Small style={{ marginBottom: space.md }}>How to use Hoof & Home as a {ROLE_NAMES[me.role].toLowerCase()}.</Small>
      {tips.map((t, i) => (
        <Card key={t.screen} style={{ marginBottom: space.sm }}>
          <Row style={{ alignItems: 'flex-start' }} gap={space.md}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: colors.moss,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: colors.forest }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{t.title}</Text>
              <Small style={{ marginTop: 2 }}>{t.body}</Small>
            </View>
          </Row>
        </Card>
      ))}
      <Spacer h={space.sm} />
      <Button
        variant="secondary"
        icon="refresh-cw"
        label={on ? 'Tips are on' : 'Show the tips again'}
        disabled={on}
        onPress={() =>
          mutate((d) => {
            const u = d.users.find((x) => x.id === me.id);
            if (u) u.tips = { on: true, seen: [] };
          })
        }
      />
      <Small style={{ marginTop: 6, textAlign: 'center' }}>Each tip pops up the next time you open that screen.</Small>
    </>
  );
}

/** Questions and answers: one list for yard owners and staff, another for horse owners (data/help.ts). Tap one to open it. */
export function Faqs() {
  const me = useMe();
  const [open, setOpen] = useState<number | undefined>(0);
  const faqs = faqsFor(me.role);
  return (
    <Card style={{ paddingVertical: 0 }}>
      {faqs.map((f, i) => {
        const isOpen = open === i;
        return (
          <View key={f.q} style={{ borderBottomWidth: i === faqs.length - 1 ? 0 : 0.5, borderBottomColor: colors.stone }}>
            <Pressable
              onPress={() => setOpen(isOpen ? undefined : i)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={({ pressed }) => [{ paddingVertical: 14 }, pressed && { opacity: 0.6 }]}
            >
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }} gap={space.sm}>
                <Text style={{ flex: 1, fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{f.q}</Text>
                <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
              </Row>
            </Pressable>
            {isOpen && <Body style={{ paddingBottom: 14 }}>{f.a}</Body>}
          </View>
        );
      })}
    </Card>
  );
}

/** Contact Hoof & Home: the type of issue, the person's email from their profile, and a message. Sent from the app. */
export function Support() {
  const { db } = useStore();
  const me = useMe();
  const [type, setType] = useState<string | undefined>();
  const [email, setEmail] = useState(me.email);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState('');
  const ok = !!type && /^\S+@\S+\.\S+$/.test(email.trim()) && !!message.trim() && !busy;

  const send = async () => {
    if (!ok) return;
    setBusy(true);
    setProblem('');
    const r = await sendSupportMessage({
      subject: `[${type}] ${db.yard.name}`,
      message: message.trim(),
      email: email.trim(),
      name: me.name,
      details: { type: type!, role: ROLE_NAMES[me.role], yard: db.yard.name, app: Platform.OS },
    });
    setBusy(false);
    if ('problem' in r) return setProblem(r.problem);
    setSent(true);
    setMessage('');
    setType(undefined);
  };

  return (
    <Card>
      <Row gap={8} style={{ marginBottom: space.sm }}>
        <Icon name="life-buoy" size={18} color={colors.forest} />
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink }}>Contact Hoof & Home</Text>
      </Row>
      <Small style={{ marginBottom: space.md }}>
        Questions about the app, something not working, or an idea? Tell us and we’ll reply by email.
      </Small>
      <Select label="Type of issue" value={type} options={ISSUE_TYPES} onChange={setType} placeholder="Choose one…" />
      <Field
        label="Your email"
        hint="From your profile. Change it here if you’d like a reply somewhere else."
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <Field
        label="Message"
        multiline
        value={message}
        onChangeText={(v) => {
          setMessage(v);
          setSent(false);
          setProblem('');
        }}
        placeholder="What happened, and what you expected"
      />
      <Button icon="send" label={busy ? 'Sending…' : 'Send to Hoof & Home'} onPress={send} disabled={!ok} />
      {!!problem && <Small style={{ marginTop: 6, textAlign: 'center', color: colors.rose }}>{problem}</Small>}
      {sent && (
        <Small style={{ marginTop: 6, textAlign: 'center', color: colors.forest }}>
          Thanks, your message has been sent. We’ll reply to {email.trim()}.
        </Small>
      )}
    </Card>
  );
}
