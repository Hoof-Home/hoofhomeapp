import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { ISSUE_TYPES, TIPS, faqsFor, tipsFor } from '@/data/help';
import { standing } from '@/data/plan';
import { sendSupportMessage } from '@/data/support';
import { useMe, useStore } from '@/data/store';
import { colors, fonts, space, tabular } from '@/theme';

import { type Press, eased } from './press';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Body, Button, Card, Field, Icon, IconBadge, ListItem, Notice, Row, Section, Select, Small, Strong } from './ui';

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
    <Sheet
      onClose={() => close(false)}
      title={tip.title}
      maxWidth={420}
      footer={
        <Row gap={10}>
          <Button variant="ghost" label="Turn tips off" onPress={() => close(true)} style={{ flex: 1, paddingHorizontal: 12 }} />
          <Button label="Got it" onPress={() => close(false)} style={{ flex: 1, paddingHorizontal: 12 }} />
        </Row>
      }
    >
      <Body>{tip.body}</Body>
    </Sheet>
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
      <Card style={{ paddingVertical: 4, marginBottom: space.lg }}>
        {tips.map((t, i) => (
          <ListItem
            key={t.screen}
            last={i === tips.length - 1}
            title={t.title}
            subtitle={t.body}
            left={
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: colors.moss,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={[{ fontFamily: fonts.sansBold, fontSize: 13, color: colors.forest }, tabular]}>{i + 1}</Text>
              </View>
            }
          />
        ))}
      </Card>
      <Button
        variant="secondary"
        icon="refresh-cw"
        label={on ? 'Tips are on' : 'Show these as I go'}
        disabled={on}
        onPress={() => {
          mutate((d) => {
            const u = d.users.find((x) => x.id === me.id);
            if (u) u.tips = { on: true, seen: [] };
          });
          toast('Tips are on');
        }}
      />
      <Small style={{ marginTop: 8, textAlign: 'center' }}>Each one pops up the next time you open that page.</Small>
    </>
  );
}

/** Questions and answers: one list for yard owners and staff, another for horse owners (data/help.ts). Tap one to open it. */
export function Faqs() {
  const me = useMe();
  const { db } = useStore();
  const [open, setOpen] = useState<number | undefined>(0);
  const faqs = faqsFor(me.role, standing(db.yard) === 'always');
  return (
    <Card style={{ paddingVertical: 4 }}>
      {faqs.map((f, i) => {
        const isOpen = open === i;
        return (
          <View key={f.q} style={{ borderBottomWidth: i === faqs.length - 1 ? 0 : 1, borderBottomColor: colors.oat }}>
            <Pressable
              onPress={() => setOpen(isOpen ? undefined : i)}
              accessibilityRole="button"
              aria-expanded={isOpen}
              style={({ pressed }: Press) => [{ paddingVertical: 15 }, eased, pressed && { opacity: 0.6 }]}
            >
              <Row style={{ justifyContent: 'space-between' }} gap={space.md}>
                <Strong style={{ flex: 1 }}>{f.q}</Strong>
                <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
              </Row>
            </Pressable>
            {isOpen && (
              <Body muted style={{ marginTop: -6, paddingBottom: 16 }}>
                {f.a}
              </Body>
            )}
          </View>
        );
      })}
    </Card>
  );
}

/** Contact Hoof & Home: the type of issue, the person's email from their profile, and a message. Sent from the app. */
export function Support() {
  const { db, tour } = useStore();
  const me = useMe();
  const [type, setType] = useState<string | undefined>();
  // Someone looking round the sample yard has a made-up email there, so they put in their own.
  const [email, setEmail] = useState(tour.on ? '' : me.email);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [problem, setProblem] = useState('');
  const ok = !!type && /^\S+@\S+\.\S+$/.test(email.trim()) && !!message.trim();

  const send = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setProblem('');
    const r = await sendSupportMessage({
      subject: `[${type}] ${tour.on ? 'Looking round the sample yard' : db.yard.name}`,
      message: message.trim(),
      email: email.trim(),
      name: tour.on ? email.trim() : me.name,
      details: {
        type: type!,
        role: ROLE_NAMES[me.role],
        yard: tour.on ? 'Sample yard' : db.yard.name,
        app: Platform.OS,
      },
    });
    setBusy(false);
    if ('problem' in r) return setProblem(r.problem);
    setSentTo(email.trim());
    setMessage('');
    setType(undefined);
  };

  if (sentTo)
    return (
      <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
        <IconBadge name="check" size={56} />
        <Strong style={{ marginTop: space.sm }}>Thanks, that’s on its way</Strong>
        <Body muted style={{ textAlign: 'center', maxWidth: 340 }}>
          We’ll reply to {sentTo}.
        </Body>
        <Button small variant="ghost" label="Send another message" onPress={() => setSentTo('')} />
      </Card>
    );

  return (
    <Section title="Contact Hoof & Home" note="A question, something not working, or an idea: tell us and we’ll reply by email.">
      <Select label="What’s it about?" value={type} options={ISSUE_TYPES} onChange={setType} placeholder="Choose one…" />
      <Field
        label="Your email"
        hint={tour.on ? undefined : 'Change it here if you’d like the reply somewhere else.'}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        placeholder="name@example.com"
        value={email}
        onChangeText={setEmail}
      />
      <Field
        label="Message"
        multiline
        value={message}
        onChangeText={(v) => {
          setMessage(v);
          setProblem('');
        }}
        placeholder="What happened, and what you expected"
      />
      {!!problem && <Notice icon="alert-circle" tone="rose" title="That didn’t send" text={problem} />}
      <Button icon="send" label="Send to Hoof & Home" busy={busy} onPress={send} disabled={!ok} />
    </Section>
  );
}
