import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import {
  BasicsFields,
  BeddingFields,
  ContactFields,
  FeedingFields,
  IdFields,
  PhotoField,
  QuirksField,
  TackFields,
  TurnoutNotes,
  tidyContacts,
} from '@/components/HorseFields';
import { Steps } from '@/components/Steps';
import {
  Body,
  Button,
  Card,
  Columns,
  DateField,
  Field,
  HorseAvatar,
  Icon,
  LinkText,
  Row,
  Screen,
  Section,
  Select,
  Small,
  Spacer,
  Strong,
  Title,
} from '@/components/ui';
import { VACCINES, blankHorse, horseMissing, setupGaps } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import type { Horse } from '@/data/types';
import { addDays, formatDate, tidyVaccinations, uid } from '@/data/util';
import { colors, space } from '@/theme';

const STEPS = ['Your horse', 'Feeding', 'Bedding and turnout', 'Health', 'Tack and quirks', 'You'] as const;

/**
 * Setting up a horse, one short step at a time, for a horse owner who has just joined. Each step saves as you
 * go, so they can stop and come back from the reminder. Their own mobile and next of kin come last.
 */
function HorseSetup() {
  const params = useLocalSearchParams<{ id?: string; fresh?: string; step?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const mine = db.horses.filter((x) => x.ownerId === me.id);
  // Carry on with a horse that's not finished. If every horse is done, go to what's left (their own details), or
  // show that it's all set up. Only start a new horse when they have none, or ask to add another.
  const unfinished = mine.find((x) => horseMissing(x).length);
  const youLeft = !me.phone.trim() || !me.emergency?.name || !me.emergency.phone;
  const start = params.id ? mine.find((x) => x.id === params.id) : params.fresh ? undefined : (unfinished ?? mine[0]);
  const [h, setH] = useState<Horse>(() => (start ? structuredClone(start) : blankHorse(me.id)));
  const [step, setStep] = useState(() =>
    params.step
      ? Math.min(STEPS.length - 1, Math.max(0, Number(params.step) || 0))
      : start && !params.id && !unfinished && youLeft
        ? STEPS.length - 1
        : 0,
  );
  const [done, setDone] = useState(() => !!start && !params.id && !unfinished && !youLeft);
  const [problem, setProblem] = useState('');
  // Adding a horse when they already have one (or more).
  const adding = !mine.some((x) => x.id === h.id) && mine.length > 0;
  const twin = mine.find((x) => x.id !== h.id && x.name.trim().toLowerCase() === h.name.trim().toLowerCase());
  const [vacc, setVacc] = useState<{ type: string; date?: string }>({ type: VACCINES[0] });
  const [farrier, setFarrier] = useState<string | undefined>();
  const [you, setYou] = useState({
    phone: me.phone,
    name: me.emergency?.name ?? '',
    kinPhone: me.emergency?.phone ?? '',
    relation: me.emergency?.relation ?? '',
  });
  const form = { h, setH };
  const name = h.name.trim() || 'your horse';

  // Saves the horse as it stands, with any vaccination and farrier visit entered on the health step.
  const saveHorse = () =>
    mutate((d) => {
      const next: Horse = { ...structuredClone(h), name: h.name.trim(), contacts: tidyContacts(h.contacts) };
      if (vacc.date && !next.vaccinations.some((v) => v.type === vacc.type && v.date === vacc.date)) {
        next.vaccinations.push({ id: uid('vac'), type: vacc.type, date: vacc.date, nextDue: addDays(vacc.date, 365) });
        tidyVaccinations(next);
      }
      const i = d.horses.findIndex((x) => x.id === next.id);
      // The yard sets these, and may have done so since this page was opened.
      if (i >= 0) {
        const { livery, barn, stableId, paddockId } = d.horses[i];
        d.horses[i] = { ...next, livery, barn, stableId, paddockId };
      } else d.horses.push(next);
      if (farrier && !d.visits.some((v) => v.horseId === next.id && v.kind === 'Farrier' && v.date === farrier)) {
        d.visits.push({
          id: uid('vis'),
          horseId: next.id,
          kind: 'Farrier',
          date: farrier,
          practitioner: next.contacts?.farrier?.name || 'Farrier',
          done: true,
        });
      }
    });

  const saveYou = () =>
    mutate((d) => {
      const u = d.users.find((x) => x.id === me.id);
      if (!u) return;
      u.phone = you.phone.trim();
      u.emergency =
        you.name.trim() || you.kinPhone.trim()
          ? { name: you.name.trim(), phone: you.kinPhone.trim(), relation: you.relation.trim() || undefined }
          : undefined;
    });

  const next = () => {
    if (step === 0 && !h.name.trim()) return setProblem('Give your horse a name to carry on.');
    if (step === 0 && twin) return setProblem(`${twin.name} is already added.`);
    if (step < STEPS.length - 1) {
      saveHorse();
      setStep(step + 1);
    } else {
      saveYou();
      setDone(true);
    }
  };

  if (done) {
    const fresh = db.horses.find((x) => x.id === h.id) ?? h;
    const gaps = setupGaps(db, db.users.find((u) => u.id === me.id) ?? me);
    return (
      <>
        <Stack.Screen options={{ title: 'All set' }} />
        <Screen>
          <View style={{ alignItems: 'center', paddingTop: space.xl, paddingBottom: space.xl, gap: space.sm }}>
            <View>
              <HorseAvatar name={fresh.name} colour={fresh.colour} photo={fresh.photo} size={104} />
              <View
                style={{
                  position: 'absolute',
                  right: -2,
                  bottom: -2,
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  borderWidth: 3,
                  borderColor: colors.linen,
                  backgroundColor: colors.forest,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="check" size={17} color={colors.cream} />
              </View>
            </View>
            <Title style={{ marginTop: space.sm, textAlign: 'center' }}>{fresh.name} is all set up</Title>
            <Body muted style={{ textAlign: 'center', maxWidth: 380 }}>
              {db.yard.name} can now see everything they need to look after {fresh.name}.
            </Body>
          </View>
          {gaps.length > 0 && (
            <Card tone="saddle" style={{ marginBottom: space.xl }}>
              <Strong>Still to add</Strong>
              {gaps.map((g) => (
                <Small key={g.label} style={{ marginTop: 4, color: colors.ink }}>
                  {g.label}: {g.missing.join(', ')}
                </Small>
              ))}
              <Small style={{ marginTop: space.sm }}>
                Add these when you can. You’ll get a reminder each day until they’re in.
              </Small>
            </Card>
          )}
          <Button label={`See ${fresh.name}’s page`} onPress={() => router.replace(`/horse/${fresh.id}`)} />
          <Spacer h={space.md} />
          <Button
            variant="secondary"
            icon="plus"
            label="Add another horse"
            onPress={() => {
              setH(blankHorse(me.id));
              setProblem('');
              setVacc({ type: VACCINES[0] });
              setFarrier(undefined);
              setStep(0);
              setDone(false);
            }}
          />
          <Spacer h={space.md} />
          <Button variant="ghost" label="Go to Home" onPress={() => router.replace('/owner')} />
        </Screen>
      </>
    );
  }

  const intro = [
    adding
      ? `Tell ${db.yard.name} about your other horse.`
      : `Tell ${db.yard.name} about your horse. It takes a few minutes, and it saves as you go.`,
    `So ${name} never misses a meal, whoever’s doing the feeds.`,
    `${db.yard.name} chooses the stable, the field and the turnout times. Tell them anything they should know.`,
    'Add what you have to hand. The rest can wait, and we’ll remind you before boosters are due.',
    `The things only you know about ${name}.`,
    `You’re the emergency contact for ${name}. If the yard can’t reach you, they’ll call your next of kin.`,
  ][step];

  return (
    <Steps
      title={adding ? 'Add another horse' : 'Set up your horse'}
      steps={STEPS}
      step={step}
      intro={intro}
      onBack={step > 0 ? () => setStep(step - 1) : undefined}
      onNext={next}
      nextLabel={step === STEPS.length - 1 ? 'Finish' : 'Next'}
      onLater={() => {
        if (h.name.trim() && !twin) saveHorse();
        if (step === STEPS.length - 1) saveYou();
        router.replace('/owner');
      }}
    >
      {step === 0 && (
        <>
          <PhotoField {...form} />
          <BasicsFields {...form} onName={() => setProblem('')} problem={problem || undefined} />
          {!!problem && twin && (
            <LinkText icon="heart" label={`Open ${twin.name}’s page`} onPress={() => router.replace(`/horse/${twin.id}`)} />
          )}
        </>
      )}

      {step === 1 && <FeedingFields {...form} />}

      {step === 2 && (
        <>
          <BeddingFields {...form} />
          <TurnoutNotes {...form} />
        </>
      )}

      {step === 3 && (
        <>
          <Section title="Last vaccination">
            {h.vaccinations.length > 0 && (
              <Row gap={8} style={{ marginBottom: space.md, alignItems: 'flex-start' }}>
                <Icon name="check" size={16} color={colors.forest} />
                <Small style={{ flex: 1 }}>
                  Already added: {h.vaccinations.map((v) => `${v.type}, ${formatDate(v.date, { year: true })}`).join('; ')}
                </Small>
              </Row>
            )}
            <Columns min={220}>
              <Select
                label="Vaccine"
                value={vacc.type}
                options={[...VACCINES]}
                onChange={(type) => setVacc((v) => ({ ...v, type }))}
              />
              <DateField
                label="Date given"
                empty="Add the date"
                value={vacc.date}
                onChange={(date) => setVacc((v) => ({ ...v, date }))}
                onClear={() => setVacc((v) => ({ ...v, date: undefined }))}
              />
            </Columns>
          </Section>
          <Section title="Vet and farrier">
            <ContactFields {...form} only={['vet', 'farrier']} />
            <DateField
              label="Last farrier visit"
              empty="Add the date"
              value={farrier}
              onChange={setFarrier}
              onClear={() => setFarrier(undefined)}
            />
          </Section>
          <Section title="Paperwork">
            <IdFields {...form} />
          </Section>
        </>
      )}

      {step === 4 && (
        <>
          <QuirksField {...form} />
          <TackFields {...form} short />
        </>
      )}

      {step === 5 && (
        <>
          <Field
            label="Your mobile"
            keyboardType="phone-pad"
            autoComplete="tel"
            value={you.phone}
            onChangeText={(v) => setYou({ ...you, phone: v })}
          />
          <Section title="Your next of kin" style={{ marginTop: space.sm }}>
            <Field
              label="Their name"
              value={you.name}
              onChangeText={(v) => setYou({ ...you, name: v })}
              placeholder="e.g. Tom Bennett"
              autoCapitalize="words"
            />
            <Columns min={150}>
              <Field
                label="Their phone"
                keyboardType="phone-pad"
                value={you.kinPhone}
                onChangeText={(v) => setYou({ ...you, kinPhone: v })}
              />
              <Field
                label="They’re your…"
                value={you.relation}
                onChangeText={(v) => setYou({ ...you, relation: v })}
                placeholder="e.g. Partner, Mum, Friend"
              />
            </Columns>
          </Section>
        </>
      )}
    </Steps>
  );
}

export default only(['owner'], HorseSetup);
