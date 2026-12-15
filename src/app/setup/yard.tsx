import { Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import { StaffInvite } from '@/components/people';
import { LessonPrice, LiveryPrices, ServicePrices } from '@/components/PriceList';
import { Body, Button, Card, Field, Row, Screen, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import { barnsOf } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

import { Barns, JoiningCode } from '../yard-settings';

const STEPS = ['Your yard', 'Barns & stables', 'Staff', 'Billing', 'Services', 'Horse owners'] as const;

/**
 * Setting up a new yard, a step at a time: the yard itself, its barns and stables, inviting staff, how
 * owners pay, the price list, and the code to share with horse owners. Everything saves as you go, and all
 * of it can be changed later in Settings.
 */
function YardSetup() {
  const { db, mutate } = useStore();
  const [step, setStep] = useState(0);
  const [yard, setYard] = useState({
    name: db.yard.name,
    address: db.yard.address,
    arenas: db.yard.arenas.join(', '),
  });
  const [pay, setPay] = useState({ accountName: '', sortCode: '', accountNumber: '', cardLink: '', ...db.yard.payment });

  const saveStep = () =>
    mutate((d) => {
      if (step === 0) {
        const arenas = yard.arenas
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean);
        d.yard.name = yard.name.trim() || d.yard.name;
        d.yard.address = yard.address.trim();
        d.yard.arenas = arenas;
        if (!arenas.includes(d.yard.lessonArena)) d.yard.lessonArena = arenas[0] ?? '';
      }
      if (step === 3)
        d.yard.payment = {
          accountName: pay.accountName.trim() || undefined,
          sortCode: pay.sortCode.trim() || undefined,
          accountNumber: pay.accountNumber.trim() || undefined,
          cardLink: pay.cardLink.trim() || undefined,
        };
    });

  const finish = () => {
    mutate((d) => {
      d.yard.setupDone = true;
    });
    router.replace('/yard');
  };
  const next = () => {
    saveStep();
    if (step < STEPS.length - 1) setStep(step + 1);
    else finish();
  };
  const stables = db.stables.length;

  return (
    <>
      <Stack.Screen options={{ title: 'Set up your yard' }} />
      <Screen>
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
              A few steps to get {db.yard.name} ready for your liveries. You can change anything later in Settings.
            </Body>
            <Field label="Yard name" value={yard.name} onChangeText={(v) => setYard({ ...yard, name: v })} />
            <Field label="Address" value={yard.address} onChangeText={(v) => setYard({ ...yard, address: v })} />
            <Field
              label="Arenas (comma separated)"
              value={yard.arenas}
              onChangeText={(v) => setYard({ ...yard, arenas: v })}
              placeholder="e.g. Indoor arena, Outdoor arena"
            />
          </>
        )}

        {step === 1 && (
          <>
            <Small style={{ marginBottom: space.md }}>
              Add each barn and how many stables it has. You have {barnsOf(db).length} barn
              {barnsOf(db).length === 1 ? '' : 's'} and {stables} stable{stables === 1 ? '' : 's'} so far.
            </Small>
            <Barns />
          </>
        )}

        {step === 2 && (
          <>
            <StaffInvite db={db} />
            <Small>Staff can also be added later from Settings → Users. You can skip this step if it's just you.</Small>
          </>
        )}

        {step === 3 && (
          <>
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, marginBottom: space.sm }}>
              How owners pay you
            </Text>
            <Small style={{ marginBottom: space.md }}>Your bank details show on every invoice.</Small>
            <Field label="Account name" value={pay.accountName} onChangeText={(v) => setPay({ ...pay, accountName: v })} />
            <Row>
              <View style={{ flex: 1 }}>
                <Field
                  label="Sort code"
                  keyboardType="number-pad"
                  placeholder="00-00-00"
                  value={pay.sortCode}
                  onChangeText={(v) => setPay({ ...pay, sortCode: v })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Account number"
                  keyboardType="number-pad"
                  value={pay.accountNumber}
                  onChangeText={(v) => setPay({ ...pay, accountNumber: v })}
                />
              </View>
            </Row>
            <Field
              label="Stripe payment link (optional)"
              autoCapitalize="none"
              keyboardType="url"
              placeholder="https://buy.stripe.com/…"
              value={pay.cardLink}
              onChangeText={(v) => setPay({ ...pay, cardLink: v })}
            />
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, marginVertical: space.sm }}>
              Monthly livery prices
            </Text>
            <LiveryPrices />
            <Small style={{ marginTop: space.sm }}>
              In Billing, “Invoice everyone” makes each month's invoices in one go, and can run by itself on a day you choose.
            </Small>
          </>
        )}

        {step === 4 && (
          <>
            <Small style={{ marginBottom: space.md }}>
              Extras you charge for, like clipping or turnout. Ones marked “owners can request” show up for owners to ask for.
            </Small>
            <LessonPrice />
            <Spacer h={space.md} />
            <ServicePrices />
          </>
        )}

        {step === 5 && (
          <>
            <JoiningCode />
            <Card tone="moss">
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.forest }}>That's it</Text>
              <Small style={{ marginTop: 4 }}>
                Share your yard code with your liveries. When they join, they're taken through adding their horse, and you get a
                notification.
              </Small>
            </Card>
          </>
        )}

        <Spacer h={space.lg} />
        <Button
          label={step === STEPS.length - 1 ? 'Finish set-up' : 'Next'}
          icon={step === STEPS.length - 1 ? 'check' : 'arrow-right'}
          onPress={next}
        />
        <Spacer h={space.sm} />
        <Row style={{ justifyContent: 'space-between' }}>
          {step > 0 ? <Button small variant="ghost" label="Back" onPress={() => setStep(step - 1)} /> : <View />}
          <Button
            small
            variant="ghost"
            label="Finish later"
            onPress={() => {
              saveStep();
              router.replace('/yard');
            }}
          />
        </Row>
      </Screen>
    </>
  );
}

export default only(['yard'], YardSetup);
