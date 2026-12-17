import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Body, Button, Card, Checkboxes, Chips, DateField, Field, Row, Screen, Select, Small, Spacer } from '@/components/ui';
import { VACCINES, blankHorse, horseMissing, setupGaps } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import { BEDDINGS, FORAGES, type Horse } from '@/data/types';
import { addDays, tidyVaccinations, today, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

const STEPS = ['Your horse', 'Feeding', 'Bedding & turnout', 'Health', 'Tack & quirks', 'Your details'] as const;
const SEXES = ['Mare', 'Gelding', 'Stallion', 'Filly', 'Colt'] as const;

/**
 * Setting up a horse, one short step at a time, for a horse owner who has just joined. Each step saves as you
 * go, so they can stop and come back from the reminder. Their own mobile and next of kin come last.
 */
function HorseSetup() {
  const params = useLocalSearchParams<{ id?: string; fresh?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const mine = db.horses.filter((x) => x.ownerId === me.id);
  // Carry on with a horse that's not finished. If every horse is done, go to what's left (their own details), or
  // show that it's all set up. Only start a new horse when they have none, or ask to add another.
  const unfinished = mine.find((x) => horseMissing(x).length);
  const youLeft = !me.phone.trim() || !me.emergency?.name || !me.emergency.phone;
  const start = params.id ? mine.find((x) => x.id === params.id) : params.fresh ? undefined : (unfinished ?? mine[0]);
  const [h, setH] = useState<Horse>(() => (start ? structuredClone(start) : blankHorse(me.id)));
  const [step, setStep] = useState(() => (start && !params.id && !unfinished && youLeft ? STEPS.length - 1 : 0));
  const [done, setDone] = useState(() => !!start && !params.id && !unfinished && !youLeft);
  const [problem, setProblem] = useState('');
  // Adding a horse when they already have one (or more).
  const adding = !mine.some((x) => x.id === h.id) && mine.length > 0;
  const twin = mine.find((x) => x.id !== h.id && x.name.trim().toLowerCase() === h.name.trim().toLowerCase());
  const [vacc, setVacc] = useState({ type: VACCINES[0] as string, date: '' });
  const [farrier, setFarrier] = useState('');
  const [you, setYou] = useState({
    phone: me.phone,
    name: me.emergency?.name ?? '',
    kinPhone: me.emergency?.phone ?? '',
    relation: me.emergency?.relation ?? '',
  });

  const set = <K extends keyof Horse>(k: K, v: Horse[K]) => setH((p) => ({ ...p, [k]: v }));
  const feed = (patch: Partial<Horse['feeding']>) => setH((p) => ({ ...p, feeding: { ...p.feeding, ...patch } }));
  const tack = (patch: Partial<Horse['tack']>) => setH((p) => ({ ...p, tack: { ...p.tack, ...patch } }));
  const contact = (k: 'vet' | 'farrier', patch: { name?: string; phone?: string }) =>
    setH((p) => ({
      ...p,
      contacts: { ...p.contacts, [k]: { name: '', phone: '', ...p.contacts?.[k], ...patch } },
    }));

  // Saves the horse as it stands, with any vaccination and farrier visit entered on the health step.
  const saveHorse = () =>
    mutate((d) => {
      const next: Horse = structuredClone(h);
      if (vacc.date && !next.vaccinations.some((v) => v.type === vacc.type && v.date === vacc.date)) {
        next.vaccinations.push({ id: uid('vac'), type: vacc.type, date: vacc.date, nextDue: addDays(vacc.date, 365) });
        tidyVaccinations(next);
      }
      for (const k of ['vet', 'farrier'] as const) {
        const c = next.contacts?.[k];
        if (c && !c.name.trim() && !c.phone.trim()) delete next.contacts![k];
      }
      const i = d.horses.findIndex((x) => x.id === next.id);
      if (i >= 0) d.horses[i] = next;
      else d.horses.push(next);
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

  const canNext = step !== 0 || !!h.name.trim();
  const next = () => {
    if (!canNext) return;
    if (step === 0 && twin) {
      setProblem(`${twin.name} is already added. To change ${twin.name}'s details, open ${twin.name} from your horses.`);
      return;
    }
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
          <Card tone="moss" style={{ alignItems: 'center', paddingVertical: space.xl }}>
            <Text style={{ fontFamily: fonts.serif, fontSize: 26, color: colors.forest }}>{fresh.name} is set up</Text>
            <Small style={{ marginTop: 6, textAlign: 'center' }}>
              {db.yard.name} can now see everything they need to look after {fresh.name}.
            </Small>
          </Card>
          {gaps.length > 0 && (
            <Card style={{ marginTop: space.md }}>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>Still to add</Text>
              {gaps.map((g) => (
                <Small key={g.label} style={{ marginTop: 4 }}>
                  {g.label}: {g.missing.join(', ')}
                </Small>
              ))}
              <Small style={{ marginTop: space.sm }}>You'll get a reminder each day until it's all there.</Small>
            </Card>
          )}
          <Spacer h={space.lg} />
          <Button icon="heart" label={`See ${fresh.name}`} onPress={() => router.replace(`/horse/${fresh.id}`)} />
          <Spacer h={space.md} />
          <Button
            variant="secondary"
            icon="plus"
            label="Add another horse"
            onPress={() => {
              setH(blankHorse(me.id));
              setProblem('');
              setVacc({ type: VACCINES[0], date: '' });
              setFarrier('');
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

  return (
    <>
      <Stack.Screen options={{ title: adding ? 'Add another horse' : 'Set up your horse' }} />
      <Screen>
        {/* Progress */}
        <Row gap={4} style={{ marginBottom: space.sm }}>
          {STEPS.map((s, i) => (
            <View
              key={s}
              style={{ flex: 1, height: 4, borderRadius: radius.sm, backgroundColor: i <= step ? colors.forest : colors.stone }}
            />
          ))}
        </Row>
        <Small style={{ marginBottom: space.xs }}>
          Step {step + 1} of {STEPS.length}
        </Small>
        <Text style={{ fontFamily: fonts.serif, fontSize: 26, color: colors.ink, marginBottom: space.md }}>{STEPS[step]}</Text>

        {step === 0 && (
          <>
            <Body muted style={{ marginBottom: space.md }}>
              {adding
                ? `Tell ${db.yard.name} about your other horse. Already added: ${mine.map((x) => x.name).join(', ')}.`
                : `Tell ${db.yard.name} about your horse. It takes a few minutes, and you can stop and finish later.`}
            </Body>
            <Field
              label="Name"
              value={h.name}
              onChangeText={(v) => {
                set('name', v);
                setProblem('');
              }}
              placeholder="e.g. Pip"
            />
            {!!problem && (
              <>
                <Small style={{ color: colors.rose, marginBottom: space.sm }}>{problem}</Small>
                {twin && (
                  <Button
                    small
                    variant="secondary"
                    icon="heart"
                    label={`Open ${twin.name}`}
                    onPress={() => router.replace(`/horse/${twin.id}`)}
                    style={{ alignSelf: 'flex-start', marginBottom: space.md }}
                  />
                )}
              </>
            )}
            <Field label="Passport name (optional)" value={h.stableName ?? ''} onChangeText={(v) => set('stableName', v)} />
            <Field label="Breed" value={h.breed} onChangeText={(v) => set('breed', v)} placeholder="e.g. Irish Sport Horse" />
            <Chips label="Sex" options={SEXES} value={h.sex} onChange={(v) => set('sex', v)} />
            <Field label="Colour" value={h.colour} onChangeText={(v) => set('colour', v)} placeholder="e.g. Bay" />
            <Row>
              <View style={{ flex: 1 }}>
                <Field
                  label="Year born"
                  keyboardType="number-pad"
                  value={h.yearOfBirth ? String(h.yearOfBirth) : ''}
                  onChangeText={(v) => set('yearOfBirth', Number(v.replace(/\D/g, '')) || 0)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Height (hh)"
                  keyboardType="decimal-pad"
                  value={h.heightHands}
                  onChangeText={(v) => set('heightHands', v)}
                  placeholder="e.g. 16.2"
                />
              </View>
            </Row>
          </>
        )}

        {step === 1 && (
          <>
            <Field
              label="Morning feed"
              value={h.feeding.am}
              onChangeText={(v) => feed({ am: v })}
              placeholder="e.g. 1 scoop chaff"
            />
            <Field label="Evening feed" value={h.feeding.pm} onChangeText={(v) => feed({ pm: v })} />
            <Checkboxes label="Forage" options={FORAGES} value={h.feeding.forage} onChange={(v) => feed({ forage: v })} />
            <Field
              label="How much forage"
              value={h.feeding.hay}
              onChangeText={(v) => feed({ hay: v })}
              placeholder="e.g. 2 nets a day"
            />
            <Field label="Supplements" value={h.feeding.supplements} onChangeText={(v) => feed({ supplements: v })} />
          </>
        )}

        {step === 2 && (
          <>
            <Checkboxes label="Bedding" options={BEDDINGS} value={h.bedding} onChange={(v) => set('bedding', v)} />
            {h.bedding?.includes('Other') && (
              <Field label="Other bedding" value={h.beddingOther ?? ''} onChangeText={(v) => set('beddingOther', v)} />
            )}
            <Field
              label="Turnout notes"
              multiline
              value={h.turnout}
              onChangeText={(v) => set('turnout', v)}
              placeholder="e.g. Comes in if it's very wet. Best turned out with Duchess."
            />
            <Small>Your yard owner chooses the stable, field and turnout times.</Small>
          </>
        )}

        {step === 3 && (
          <>
            <Row>
              <View style={{ flex: 1 }}>
                <Field label="Passport number" value={h.passportNumber ?? ''} onChangeText={(v) => set('passportNumber', v)} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Microchip" value={h.microchip ?? ''} onChangeText={(v) => set('microchip', v)} />
              </View>
            </Row>
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, marginBottom: space.sm }}>
              Last vaccination
            </Text>
            {h.vaccinations.length > 0 && (
              <Small style={{ marginBottom: space.sm }}>
                Recorded: {h.vaccinations.map((v) => `${v.type} (${v.date})`).join(', ')}
              </Small>
            )}
            <Select label="Vaccine" value={vacc.type} options={[...VACCINES]} onChange={(v) => setVacc({ ...vacc, type: v })} />
            {vacc.date ? (
              <DateField label="Date given" value={vacc.date} onChange={(v) => setVacc({ ...vacc, date: v })} />
            ) : (
              <View style={{ marginBottom: space.md }}>
                <Button
                  small
                  variant="secondary"
                  icon="calendar"
                  label="Add the date given"
                  onPress={() => setVacc({ ...vacc, date: today() })}
                />
              </View>
            )}
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, marginBottom: space.sm }}>
              Last farrier visit (optional)
            </Text>
            {farrier ? (
              <DateField label="Date" value={farrier} onChange={setFarrier} />
            ) : (
              <View style={{ marginBottom: space.md }}>
                <Button small variant="secondary" icon="calendar" label="Add a date" onPress={() => setFarrier(today())} />
              </View>
            )}
            <Row>
              <View style={{ flex: 1 }}>
                <Field label="Vet" value={h.contacts?.vet?.name ?? ''} onChangeText={(v) => contact('vet', { name: v })} />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Vet's phone"
                  keyboardType="phone-pad"
                  value={h.contacts?.vet?.phone ?? ''}
                  onChangeText={(v) => contact('vet', { phone: v })}
                />
              </View>
            </Row>
            <Row>
              <View style={{ flex: 1 }}>
                <Field
                  label="Farrier"
                  value={h.contacts?.farrier?.name ?? ''}
                  onChangeText={(v) => contact('farrier', { name: v })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Farrier's phone"
                  keyboardType="phone-pad"
                  value={h.contacts?.farrier?.phone ?? ''}
                  onChangeText={(v) => contact('farrier', { phone: v })}
                />
              </View>
            </Row>
          </>
        )}

        {step === 4 && (
          <>
            <Field label="Saddle" value={h.tack.saddle} onChangeText={(v) => tack({ saddle: v })} />
            <Field label="Bridle & bit" value={h.tack.bridle} onChangeText={(v) => tack({ bridle: v })} />
            <Field
              label="Rugs"
              value={h.tack.rugs}
              onChangeText={(v) => tack({ rugs: v })}
              placeholder="e.g. 100g turnout, fleece"
            />
            <Field
              label="Rug size"
              value={h.tack.rugSize ?? ''}
              onChangeText={(v) => tack({ rugSize: v })}
              placeholder={'e.g. 6\'3" or 190cm'}
            />
            <Field
              label="Quirks & needs"
              multiline
              value={h.quirks}
              onChangeText={(v) => set('quirks', v)}
              placeholder="Anything the yard team should know: good to catch, nervous of clippers…"
            />
          </>
        )}

        {step === 5 && (
          <>
            <Body muted style={{ marginBottom: space.md }}>
              You're the emergency contact for {h.name || 'your horse'}. If the yard can't reach you, they'll call your next of
              kin.
            </Body>
            <Field
              label="Your mobile"
              keyboardType="phone-pad"
              value={you.phone}
              onChangeText={(v) => setYou({ ...you, phone: v })}
            />
            <Field label="Next of kin" value={you.name} onChangeText={(v) => setYou({ ...you, name: v })} placeholder="Name" />
            <Field
              label="Their phone"
              keyboardType="phone-pad"
              value={you.kinPhone}
              onChangeText={(v) => setYou({ ...you, kinPhone: v })}
            />
            <Field
              label="Relationship"
              value={you.relation}
              onChangeText={(v) => setYou({ ...you, relation: v })}
              placeholder="e.g. Partner, Mum, Friend"
            />
          </>
        )}

        <Spacer h={space.md} />
        <Button
          label={step === STEPS.length - 1 ? 'Finish' : 'Next'}
          icon={step === STEPS.length - 1 ? 'check' : 'arrow-right'}
          onPress={next}
          disabled={!canNext}
        />
        <Spacer h={space.sm} />
        <Row style={{ justifyContent: 'space-between' }}>
          {step > 0 ? <Button small variant="ghost" label="Back" onPress={() => setStep(step - 1)} /> : <View />}
          <Button
            small
            variant="ghost"
            label="Finish later"
            onPress={() => {
              if (h.name.trim()) saveHorse();
              router.replace('/owner');
            }}
          />
        </Row>
      </Screen>
    </>
  );
}

export default only(['owner'], HorseSetup);
