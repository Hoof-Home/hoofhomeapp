import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Checkbox,
  Checkboxes,
  Empty,
  Chips,
  DateField,
  Field,
  KeyValue,
  Screen,
  Section,
  Select,
  Small,
  Spacer,
  Toggle,
} from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { BEDDINGS, FORAGES, TURNOUT_TIMES } from '@/data/types';
import type { Contact, ContactKind, Horse, LiveryType, TurnoutTime } from '@/data/types';
import { barnsOf, horseBarn, today, uid } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { only } from '@/components/guards';
import { blankHorse } from '@/data/setup';

const SEXES = ['Mare', 'Gelding', 'Stallion', 'Filly', 'Colt'] as const;
const LIVERIES = ['Full', 'Part', 'DIY', 'Grass', 'Retirement'] as const;
const COLOURS = ['Bay', 'Dark bay', 'Chestnut', 'Grey', 'Black', 'Dun', 'Palomino', 'Skewbald', 'Piebald', 'Roan'] as const;

/** A date that may not have been recorded yet: an "Add date" button until it has, then the date with a way to clear it. */
function OptionalDate({ label, value, onChange }: { label: string; value?: string; onChange: (v?: string) => void }) {
  if (!value) {
    return (
      <View style={{ marginBottom: space.md }}>
        <Small style={{ marginBottom: 6 }}>{label}: not recorded</Small>
        <Button
          small
          variant="secondary"
          icon="calendar"
          label={`Add ${label.toLowerCase()} date`}
          onPress={() => onChange(today())}
        />
      </View>
    );
  }
  return (
    <>
      <DateField label={label} value={value} onChange={onChange} />
      <Pressable onPress={() => onChange(undefined)} style={{ marginTop: -6, marginBottom: space.md }}>
        <Small style={{ textDecorationLine: 'underline' }}>Clear date</Small>
      </Pressable>
    </>
  );
}

/** Add a new horse, or edit every detail of an existing one. */
function EditHorse() {
  const { id, vet, contacts } = useLocalSearchParams<{ id?: string; vet?: string; contacts?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const existing = db.horses.find((h) => h.id === id);
  const [h, setH] = useState<Horse>(() => {
    const base = existing ? structuredClone(existing) : blankHorse(me.id);
    if (vet) base.underVetCare = true;
    return base;
  });
  const isYard = me.role === 'yard';

  const set = <K extends keyof Horse>(k: K, v: Horse[K]) => setH((p) => ({ ...p, [k]: v }));
  const setFeed = (k: keyof Horse['feeding'], v: string) => setH((p) => ({ ...p, feeding: { ...p.feeding, [k]: v } }));
  const setTack = (k: keyof Horse['tack'], v: string) => setH((p) => ({ ...p, tack: { ...p.tack, [k]: v } }));

  const setWorm = (patch: Partial<NonNullable<Horse['worming']>>) =>
    setH((p) => ({ ...p, worming: { wec: false, ...p.worming, ...patch } }));

  const setContact = (k: ContactKind, f: keyof Contact, v: string) =>
    setH((p) => ({
      ...p,
      contacts: { ...p.contacts, [k]: { name: '', phone: '', ...p.contacts?.[k], [f]: v } },
    }));

  const save = () => {
    if (!h.name.trim()) return;
    // Tidy contacts: trim them, and drop any left blank.
    const tidy: Horse['contacts'] = {};
    for (const [k, c] of Object.entries(h.contacts ?? {}) as [ContactKind, Contact][]) {
      const name = c.name.trim();
      const phone = c.phone.trim();
      const practice = c.practice?.trim() || undefined;
      if (name || phone)
        tidy[k] = { name: name || (k === 'vet' ? 'Vet' : k === 'farrier' ? 'Farrier' : 'Physio'), phone, practice };
    }
    const next: Horse = { ...h, contacts: tidy };
    // Only the yard owner sets livery, barn, stable and turnout field.
    if (!isYard) {
      next.livery = existing?.livery ?? 'Full';
      next.barn = existing?.barn;
      next.stableId = existing?.stableId;
      next.paddockId = existing?.paddockId;
    }
    if (!next.bedding?.includes('Other')) next.beddingOther = undefined;
    mutate((d) => {
      const i = d.horses.findIndex((x) => x.id === next.id);
      if (i >= 0) d.horses[i] = next;
      else d.horses.push(next);
    });
    if (existing) goBack();
    else router.replace(`/horse/${h.id}`);
  };

  const taken = new Set(db.horses.filter((x) => x.id !== h.id && x.stableId).map((x) => x.stableId));
  const barn = horseBarn(db, h);
  // Free stables, only from the chosen barn once one is picked.
  const freeStables = db.stables.filter((s) => (!taken.has(s.id) || s.id === h.stableId) && (!barn || s.block === barn));

  const ownerUser = db.users.find((u) => u.id === h.ownerId);

  const contactsSection = (
    <Section title="Contacts">
      <Small style={{ marginBottom: space.md }}>
        The emergency contact for {h.name || 'this horse'} is {ownerUser?.name ?? 'its owner'}. If they can't be reached, the yard
        calls their next of kin, set on their profile.
      </Small>
      {(
        [
          ['vet', 'Vet', 'Practice or vet', 'e.g. Ashby Equine Vets'],
          ['farrier', 'Farrier', 'Farrier', 'e.g. Will Barker'],
          ['physio', 'Physio', 'Physio', 'e.g. Jess Morgan'],
          ['dentist', 'Dentist', 'Equine dentist', 'e.g. Sam Price'],
        ] as const
      ).map(([k, label, nameLabel, eg]) => (
        <React.Fragment key={k}>
          <Field
            label={nameLabel}
            value={h.contacts?.[k]?.name ?? ''}
            onChangeText={(v) => setContact(k, 'name', v)}
            placeholder={eg}
          />
          {k === 'vet' && (
            <Field
              label="Usual vet at the practice"
              value={h.contacts?.vet?.practice ?? ''}
              onChangeText={(v) => setContact('vet', 'practice', v)}
              placeholder="Optional"
            />
          )}
          <Field
            label={`${label} phone`}
            keyboardType="phone-pad"
            value={h.contacts?.[k]?.phone ?? ''}
            onChangeText={(v) => setContact(k, 'phone', v)}
            placeholder="e.g. 07700 900 123"
          />
        </React.Fragment>
      ))}
    </Section>
  );

  // Horse owners can only edit their own horses.
  if (existing && me.role === 'owner' && existing.ownerId !== me.id) {
    return (
      <Screen>
        <Empty icon="lock" text="You can only edit your own horses." />
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: existing ? `Edit ${existing.name}` : 'Add a horse' }} />
      <Screen>
        {contacts ? contactsSection : null}
        {vet ? (
          <Section title="Vet care">
            <Toggle
              label="Under vet care"
              value={h.underVetCare}
              onChange={(v) => set('underVetCare', v)}
              hint="Shows a flag for the yard team on every screen."
            />
            <Field
              label="What the yard needs to know"
              multiline
              value={h.vetCareNote ?? ''}
              onChangeText={(v) => set('vetCareNote', v)}
              placeholder="e.g. Box rest, poultice near fore daily, vet recheck Friday"
            />
          </Section>
        ) : null}

        <Section title="The basics">
          <Field label="Name" value={h.name} onChangeText={(v) => set('name', v)} placeholder="e.g. Bramble" />
          <Field label="Passport / show name" value={h.stableName ?? ''} onChangeText={(v) => set('stableName', v)} />
          <Field label="Breed" value={h.breed} onChangeText={(v) => set('breed', v)} placeholder="e.g. Irish Draught × TB" />
          <Chips label="Sex" options={SEXES} value={h.sex} onChange={(v) => set('sex', v)} />
          <Chips
            label="Colour"
            options={COLOURS}
            value={COLOURS.find((c) => c === h.colour)}
            onChange={(v) => set('colour', v)}
          />
          <Field label="Or describe the colour" value={h.colour} onChangeText={(v) => set('colour', v)} />
          <Field
            label="Markings"
            value={h.markings ?? ''}
            onChangeText={(v) => set('markings', v)}
            placeholder="e.g. Star, near hind sock"
          />
          <Field
            label="Year of birth"
            keyboardType="number-pad"
            value={String(h.yearOfBirth || '')}
            onChangeText={(v) => set('yearOfBirth', Number(v.replace(/\D/g, '')) || 0)}
          />
          <Field
            label="Height (hands)"
            keyboardType="decimal-pad"
            value={h.heightHands}
            onChangeText={(v) => set('heightHands', v)}
            placeholder="e.g. 16.2"
          />
          <Field label="Microchip number" value={h.microchip ?? ''} onChangeText={(v) => set('microchip', v)} />
          <Field label="Passport number (UELN)" value={h.passportNumber ?? ''} onChangeText={(v) => set('passportNumber', v)} />
        </Section>

        <Section title="Livery & turnout">
          {!isYard &&
            (existing ? (
              <>
                <Card style={{ paddingVertical: 4 }}>
                  <KeyValue label="Livery" value={existing.livery} />
                  <KeyValue label="Barn" value={horseBarn(db, existing)} />
                  <KeyValue label="Stable" value={db.stables.find((x) => x.id === existing.stableId)?.name} />
                  <KeyValue label="Turnout field" value={db.paddocks.find((x) => x.id === existing.paddockId)?.name} last />
                </Card>
                <Small style={{ marginTop: 6, marginBottom: space.md }}>
                  Set by {db.yard.name}. Ask the yard if any of these need to change.
                </Small>
              </>
            ) : (
              <Card tone="moss" style={{ marginBottom: space.md }}>
                <Body>{db.yard.name} will set your horse's livery, stable and turnout field.</Body>
              </Card>
            ))}
          {isYard && (
            <>
              <Chips label="Livery" options={LIVERIES} value={h.livery} onChange={(v) => set('livery', v as LiveryType)} />
              <Select
                label="Barn"
                options={['Not set', ...barnsOf(db)]}
                value={barn ?? 'Not set'}
                onChange={(b) => {
                  const next = b === 'Not set' ? undefined : b;
                  const stable = db.stables.find((s) => s.id === h.stableId);
                  // Moving barn clears a stable that belongs to a different barn.
                  setH((x) => ({ ...x, barn: next, stableId: stable && stable.block !== next ? undefined : x.stableId }));
                }}
              />
              <Select
                label="Stable"
                options={['None', ...freeStables.map((s) => s.name)]}
                value={db.stables.find((s) => s.id === h.stableId)?.name ?? 'None'}
                onChange={(name) => {
                  const s = db.stables.find((x) => x.name === name);
                  setH((x) => ({ ...x, stableId: s?.id, barn: s ? s.block : x.barn }));
                }}
              />
              <Chips
                label="Turnout field"
                options={['None', ...db.paddocks.map((p) => p.name)]}
                value={db.paddocks.find((p) => p.id === h.paddockId)?.name ?? 'None'}
                onChange={(name) => set('paddockId', db.paddocks.find((p) => p.name === name)?.id)}
              />
            </>
          )}
          <Select
            label="Winter turnout"
            options={['Not set', ...TURNOUT_TIMES]}
            value={h.turnoutWinter ?? 'Not set'}
            onChange={(v) => set('turnoutWinter', v === 'Not set' ? undefined : (v as TurnoutTime))}
          />
          <Select
            label="Summer turnout"
            options={['Not set', ...TURNOUT_TIMES]}
            value={h.turnoutSummer ?? 'Not set'}
            onChange={(v) => set('turnoutSummer', v === 'Not set' ? undefined : (v as TurnoutTime))}
          />
          <Field
            label="Turnout notes"
            value={h.turnout}
            onChangeText={(v) => set('turnout', v)}
            placeholder="Optional, e.g. in if it's very wet, out with the geldings"
          />
        </Section>

        <Section title="Feeding">
          <Field label="Morning feed" value={h.feeding.am} onChangeText={(v) => setFeed('am', v)} />
          <Field label="Evening feed" value={h.feeding.pm} onChangeText={(v) => setFeed('pm', v)} />
          <Checkboxes
            label="Hay or haylage"
            options={FORAGES}
            value={h.feeding.forage}
            onChange={(v) => setH((p) => ({ ...p, feeding: { ...p.feeding, forage: v } }))}
          />
          <Field
            label={`How much ${h.feeding.forage?.length ? h.feeding.forage.join(' and ').toLowerCase() : 'hay or haylage'}`}
            value={h.feeding.hay}
            onChangeText={(v) => setFeed('hay', v)}
            placeholder="e.g. 1 net morning, 2 nets night, soaked"
          />
          <Field label="Supplements" value={h.feeding.supplements} onChangeText={(v) => setFeed('supplements', v)} />
          <Field label="Feeding notes" multiline value={h.feeding.notes} onChangeText={(v) => setFeed('notes', v)} />
        </Section>

        <Section title="Bedding">
          <Checkboxes label="Bedding" options={BEDDINGS} value={h.bedding} onChange={(v) => set('bedding', v)} />
          {h.bedding?.includes('Other') && (
            <Field
              label="Other bedding"
              value={h.beddingOther ?? ''}
              onChangeText={(v) => set('beddingOther', v)}
              placeholder="e.g. Wood pellets, rubber matting"
            />
          )}
        </Section>

        <Section title="Worming">
          <Checkbox label="On a worm egg count (WEC) programme" value={!!h.worming?.wec} onChange={(v) => setWorm({ wec: v })} />
          <Spacer h={space.sm} />
          {h.worming?.wec && (
            <>
              <OptionalDate label="Last WEC" value={h.worming.lastWec} onChange={(v) => setWorm({ lastWec: v })} />
              <Field
                label="WEC result"
                value={h.worming.wecResult ?? ''}
                onChangeText={(v) => setWorm({ wecResult: v })}
                placeholder="e.g. 50 epg"
              />
            </>
          )}
          <OptionalDate label="Last wormed" value={h.worming?.lastWormed} onChange={(v) => setWorm({ lastWormed: v })} />
          <Field
            label="Wormer used"
            value={h.worming?.wormer ?? ''}
            onChangeText={(v) => setWorm({ wormer: v })}
            placeholder="e.g. Equest Pramox"
          />
        </Section>

        <Section title="Tack & rugs">
          <Field label="Saddle" value={h.tack.saddle} onChangeText={(v) => setTack('saddle', v)} />
          <Field label="Bridle" value={h.tack.bridle} onChangeText={(v) => setTack('bridle', v)} />
          <Field label="Bit" value={h.tack.bit} onChangeText={(v) => setTack('bit', v)} />
          <Field label="Rugs" value={h.tack.rugs} onChangeText={(v) => setTack('rugs', v)} />
          <Field
            label="Rug size"
            value={h.tack.rugSize ?? ''}
            onChangeText={(v) => setTack('rugSize', v)}
            placeholder={'e.g. 6\'3" or 190cm'}
          />
          <Field label="Boots" value={h.tack.boots} onChangeText={(v) => setTack('boots', v)} />
          <Field label="Peg number" value={h.tack.peg ?? ''} onChangeText={(v) => setTack('peg', v)} placeholder="e.g. 12" />
        </Section>

        <Section title="Quirks & needs">
          <Field
            label="Anything the yard team should know"
            multiline
            value={h.quirks}
            onChangeText={(v) => set('quirks', v)}
            placeholder="Habits, handling tips, allergies, who they can't go out with…"
          />
        </Section>

        {!contacts && contactsSection}

        {!vet && (
          <Section title="Vet care">
            <Toggle label="Under vet care" value={h.underVetCare} onChange={(v) => set('underVetCare', v)} />
            {h.underVetCare && (
              <Field
                label="Care instructions"
                multiline
                value={h.vetCareNote ?? ''}
                onChangeText={(v) => set('vetCareNote', v)}
              />
            )}
          </Section>
        )}

        <Button label={existing ? 'Save changes' : 'Add horse'} onPress={save} disabled={!h.name.trim()} />
        <Spacer h={space.xl} />
      </Screen>
    </>
  );
}

export default only(['yard', 'owner'], EditHorse);
