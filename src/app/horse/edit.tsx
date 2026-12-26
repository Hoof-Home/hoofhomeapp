import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import {
  BasicsFields,
  ContactFields,
  FeedingFields,
  type HorseForm,
  OwnerField,
  PhotoField,
  QuirksField,
  TackFields,
  VetCareFields,
  WormingFields,
  YardFields,
  tidyContacts,
} from '@/components/HorseFields';
import { toast } from '@/components/Toast';
import { Body, Button, Empty, Screen, Section } from '@/components/ui';
import { goBack } from '@/data/nav';
import { blankHorse } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import type { Horse } from '@/data/types';

/** The parts of a horse's record that can be changed. Each has its own Edit on the horse's page (?part=feeding). */
const PARTS: { key: string; title: string; ask: (f: HorseForm) => React.ReactNode }[] = [
  { key: 'identity', title: 'About', ask: (f) => <Identity {...f} /> },
  { key: 'yard', title: 'Stable and turnout', ask: (f) => <YardFields {...f} /> },
  { key: 'feeding', title: 'Feeding', ask: (f) => <FeedingFields {...f} /> },
  { key: 'quirks', title: 'Quirks and needs', ask: (f) => <QuirksField {...f} /> },
  { key: 'tack', title: 'Tack and rugs', ask: (f) => <TackFields {...f} /> },
  { key: 'worming', title: 'Worming', ask: (f) => <WormingFields {...f} /> },
  { key: 'contacts', title: 'Vet, farrier and others', ask: (f) => <ContactFields {...f} /> },
  { key: 'vet', title: 'Vet care', ask: (f) => <VetCareFields {...f} /> },
];

function Identity(f: HorseForm) {
  const me = useMe();
  return (
    <>
      {me.role === 'yard' && <OwnerField {...f} />}
      <BasicsFields {...f} ids />
    </>
  );
}

/** Changes a horse: one part of its record, or all of them. The yard owner adds horses here too. */
function EditHorse() {
  const { id, part } = useLocalSearchParams<{ id?: string; part?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const existing = db.horses.find((h) => h.id === id);
  const one = PARTS.find((p) => p.key === part);
  const [start] = useState<Horse>(() => (existing ? structuredClone(existing) : blankHorse(me.id)));
  const [h, setH] = useState<Horse>(() =>
    // "Mark as under vet care" opens with it already switched on.
    structuredClone(part === 'vet' && !start.underVetCare ? { ...start, underVetCare: true } : start),
  );
  const form = { h, setH };

  // Horse owners add theirs a step at a time.
  if (!id && me.role === 'owner') return <Redirect href="/setup/horse?fresh=1" />;
  // Horse owners can only edit their own horses.
  if (id && (!existing || (me.role === 'owner' && existing.ownerId !== me.id)))
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Edit' }} />
        <Empty icon="lock" text={existing ? 'You can only edit your own horses.' : 'This horse isn’t on the yard any more.'} />
      </Screen>
    );

  const save = () => {
    const name = h.name.trim();
    if (!name) return;
    const next: Horse = { ...h, name, contacts: tidyContacts(h.contacts) };
    if (!next.bedding?.includes('Other')) next.beddingOther = undefined;
    if (!next.underVetCare) next.vetCareNote = undefined;
    mutate((d) => {
      const x = d.horses.find((y) => y.id === next.id);
      if (!x) return void d.horses.push(next);
      // Only what was changed here, so nobody else's change made in the meantime is put back.
      for (const k of Object.keys(next) as (keyof Horse)[])
        if (JSON.stringify(next[k]) !== JSON.stringify(start[k])) (x as Record<keyof Horse, unknown>)[k] = next[k];
    });
    if (existing) {
      goBack(`/horse/${existing.id}`);
      toast('Saved');
    } else {
      router.replace(`/horse/${h.id}`);
      toast(`${name} added`);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: !existing ? 'Add a horse' : one ? `${existing.name}: ${one.title.toLowerCase()}` : `Edit ${existing.name}`,
        }}
      />
      <Screen footer={<Button label={existing ? 'Save' : 'Add horse'} onPress={save} disabled={!h.name.trim()} />}>
        {one ? (
          one.ask(form)
        ) : existing ? (
          PARTS.map((p) => (
            <Section key={p.key} title={p.key === 'identity' ? `About ${existing.name}` : p.title}>
              {p.ask(form)}
            </Section>
          ))
        ) : (
          <>
            <PhotoField {...form} />
            <OwnerField {...form} />
            <BasicsFields {...form} />
            <Section title="At the yard">
              <YardFields {...form} routine={false} />
            </Section>
            <Body muted>Feeding, tack, vaccinations and the rest go on their page once they’re added.</Body>
          </>
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'owner'], EditHorse);
