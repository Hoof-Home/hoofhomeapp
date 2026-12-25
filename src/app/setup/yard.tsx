import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Barns } from '@/components/Barns';
import { JoiningCode, StaffInvite } from '@/components/codes';
import { only } from '@/components/guards';
import { type PayDetails, PaymentFields, payDetails, tidyPay } from '@/components/PaymentFields';
import { LessonPrice, LiveryPrices, ServicePrices } from '@/components/PriceList';
import { Steps } from '@/components/Steps';
import { toast } from '@/components/Toast';
import { Body, Button, Field, NameList, Notice, Screen, Section, Small } from '@/components/ui';
import { on } from '@/data/features';
import { goBack } from '@/data/nav';
import { useStore } from '@/data/store';
import { space } from '@/theme';

/** The checklist on Today (components/GettingStarted.tsx) opens these by number. */
const STEPS = [
  'Your yard',
  'Barns and stables',
  'Getting paid',
  'Lessons and extras',
  'Your staff',
  'Your horse owners',
] as const;

const INTRO: Record<number, string> = {
  0: 'A few short steps to get ready for your liveries. You can change any of it later in Settings.',
  2: 'Your bank details go on every invoice, so owners know where to pay.',
  3: 'What you charge on top of livery. We’ve started you off with some usual ones, so change or remove what you like.',
  4: 'Skip this if it’s just you. You can invite staff whenever you like from Settings.',
  5: 'When someone joins, they’re taken through adding their horse, and you’re told.',
};

/**
 * Setting up a new yard, a step at a time. Everything saves as you go, and all of it can be changed later in Settings.
 * With ?one=1 it's just the one step, opened from the checklist on Today, and goes back there when it's saved.
 */
function YardSetup() {
  const { db, mutate } = useStore();
  const params = useLocalSearchParams<{ step?: string; one?: string }>();
  const [step, setStep] = useState(() => Math.min(STEPS.length - 1, Math.max(0, Number(params.step) || 0)));
  const [yard, setYard] = useState({ name: db.yard.name, address: db.yard.address, arenas: db.yard.arenas });
  const [pay, setPay] = useState<PayDetails>(() => payDetails(db.yard));

  const save = () =>
    mutate((d) => {
      if (step === 0) {
        d.yard.name = yard.name.trim() || d.yard.name;
        d.yard.address = yard.address.trim();
        d.yard.arenas = yard.arenas;
        if (!yard.arenas.includes(d.yard.lessonArena)) d.yard.lessonArena = yard.arenas[0] ?? '';
      }
      if (step === 2) d.yard.payment = tidyPay(pay);
    });

  const body = (
    <>
      {step === 0 && (
        <>
          <Field label="Yard name" value={yard.name} onChangeText={(v) => setYard({ ...yard, name: v })} />
          <Field
            label="Address"
            value={yard.address}
            onChangeText={(v) => setYard({ ...yard, address: v })}
            autoComplete="street-address"
            placeholder="e.g. Oakfield Lane, Ashford"
          />
          {on(db, 'arenas') && (
            <NameList
              label="Arenas"
              hint="For lessons, and for booking time in. Leave it empty if you don’t have any."
              items={yard.arenas}
              onChange={(arenas) => setYard({ ...yard, arenas })}
              placeholder="e.g. Indoor arena"
            />
          )}
        </>
      )}

      {step === 1 && <Barns />}

      {step === 2 && (
        <>
          <Section title="How owners pay you">
            <PaymentFields value={pay} onChange={setPay} />
          </Section>
          <LiveryPrices />
          <Small>In Billing, “Invoice everyone” makes the month’s invoices in one go, or by itself on a day you choose.</Small>
        </>
      )}

      {step === 3 && (
        <>
          {on(db, 'lessons') && <LessonPrice />}
          <ServicePrices />
        </>
      )}

      {step === 4 && <StaffInvite />}

      {step === 5 && <JoiningCode />}
    </>
  );

  if (params.one)
    return (
      <>
        <Stack.Screen options={{ title: STEPS[step] }} />
        <Screen
          footer={
            <Button
              label="Done"
              onPress={() => {
                save();
                goBack();
                toast('Saved');
              }}
            />
          }
        >
          {!!INTRO[step] && step !== 0 && (
            <Body muted style={{ marginBottom: 22 }}>
              {INTRO[step]}
            </Body>
          )}
          {body}
        </Screen>
      </>
    );

  const last = step === STEPS.length - 1;
  return (
    <Steps
      title="Set up your yard"
      steps={STEPS}
      step={step}
      intro={INTRO[step]}
      onBack={
        step > 0
          ? () => {
              save();
              setStep(step - 1);
            }
          : undefined
      }
      nextLabel={last ? 'Finish' : 'Next'}
      onNext={() => {
        save();
        if (!last) return setStep(step + 1);
        mutate((d) => {
          d.yard.setupDone = true;
        });
        router.replace('/yard');
        toast(`${db.yard.name} is ready`);
      }}
      onLater={() => {
        save();
        router.replace('/yard');
      }}
    >
      {body}
      {last && (
        <Notice
          icon="check-circle"
          tone="moss"
          title="That’s everything"
          text="Send the code to your liveries and watch the horses arrive."
        />
      )}
    </Steps>
  );
}

export default only(['yard'], YardSetup);
