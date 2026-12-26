import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { pickImage } from '@/data/images';
import { VACCINES } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import {
  BEDDINGS,
  type Contact,
  type ContactKind,
  FORAGES,
  type Horse,
  type LiveryType,
  type Paddock,
  type Stable,
  TURNOUT_TIMES,
  type TurnoutTime,
} from '@/data/types';
import { ageFrom, barnsOf, horseBarn } from '@/data/util';
import { colors, space } from '@/theme';

import {
  Button,
  Card,
  Checkbox,
  Checkboxes,
  Chips,
  Columns,
  DateField,
  Facts,
  Field,
  HorseAvatar,
  Icon,
  Row,
  Select,
  Small,
  Toggle,
} from './ui';

/**
 * The questions about a horse, grouped the way its page is. Set-up asks them a step at a time, and Edit opens one group
 * (or all of them), so they're only written once.
 */
export type HorseForm = { h: Horse; setH: React.Dispatch<React.SetStateAction<Horse>> };

const SEXES = ['Mare', 'Gelding', 'Stallion', 'Filly', 'Colt'] as const;
const LIVERIES = ['Full', 'Part', 'DIY', 'Grass', 'Retirement'] as const;
const COLOURS = ['Bay', 'Dark bay', 'Chestnut', 'Grey', 'Black', 'Dun', 'Palomino', 'Skewbald', 'Piebald', 'Roan'];
const OTHER_COLOUR = 'Something else';
const NOT_SET = 'Not set';
const NONE = 'None';

function setter({ setH }: HorseForm) {
  return <K extends keyof Horse>(k: K, v: Horse[K]) => setH((p) => ({ ...p, [k]: v }));
}

/** The horse's picture, tapped to add or change it. */
export function PhotoField({ h, setH }: HorseForm) {
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    setBusy(true);
    try {
      const uri = await pickImage();
      if (uri) setH((p) => ({ ...p, photo: uri }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Row gap={space.lg} style={{ marginBottom: 22 }}>
      {h.photo || h.name.trim() ? (
        <HorseAvatar name={h.name || 'H'} colour={h.colour} photo={h.photo} size={76} />
      ) : (
        <Pressable
          onPress={pick}
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          style={{
            width: 76,
            height: 76,
            borderRadius: 38,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.oat,
          }}
        >
          <Icon name="camera" size={24} color={colors.saddle} />
        </Pressable>
      )}
      <Button
        small
        variant="secondary"
        icon="camera"
        label={h.photo ? 'Change photo' : 'Add a photo'}
        busy={busy}
        onPress={pick}
      />
    </Row>
  );
}

export function BasicsFields({
  onName,
  problem,
  ids,
  ...form
}: HorseForm & {
  /** Told when the name is typed in. */
  onName?: () => void;
  /** What's wrong with the name. */
  problem?: string;
  /** With the microchip and passport numbers too. */
  ids?: boolean;
}) {
  const { h } = form;
  const set = setter(form);
  const known = COLOURS.includes(h.colour);
  const [other, setOther] = useState(!!h.colour && !known);
  const thisYear = new Date().getFullYear();
  const oddYear =
    !!h.yearOfBirth && String(h.yearOfBirth).length >= 4 && (h.yearOfBirth > thisYear || h.yearOfBirth < thisYear - 60);
  return (
    <>
      <Field
        label="Name"
        value={h.name}
        onChangeText={(v) => {
          set('name', v);
          onName?.();
        }}
        placeholder="e.g. Pip"
        autoCapitalize="words"
        problem={problem}
      />
      <Field
        label="Passport or show name"
        optional
        value={h.stableName ?? ''}
        onChangeText={(v) => set('stableName', v)}
        autoCapitalize="words"
      />
      <Field
        label="Breed"
        value={h.breed}
        onChangeText={(v) => set('breed', v)}
        placeholder="e.g. Irish Sport Horse"
        autoCapitalize="words"
      />
      <Chips label="Sex" options={SEXES} value={h.sex} onChange={(v) => set('sex', v)} />
      <Select
        label="Colour"
        options={[...COLOURS, OTHER_COLOUR]}
        value={other ? OTHER_COLOUR : known ? h.colour : undefined}
        onChange={(v) => {
          setOther(v === OTHER_COLOUR);
          set('colour', v === OTHER_COLOUR ? '' : v);
        }}
      />
      {other && (
        <Field
          label="What colour?"
          value={h.colour}
          onChangeText={(v) => set('colour', v)}
          placeholder="e.g. Liver chestnut"
          autoFocus={!h.colour}
        />
      )}
      <Columns min={140}>
        <Field
          label="Year born"
          keyboardType="number-pad"
          maxLength={4}
          value={h.yearOfBirth ? String(h.yearOfBirth) : ''}
          onChangeText={(v) => set('yearOfBirth', Number(v.replace(/\D/g, '')) || 0)}
          placeholder={`e.g. ${thisYear - 10}`}
          hint={h.yearOfBirth > 1900 && !oddYear ? `${ageFrom(h.yearOfBirth)} years old` : undefined}
          problem={oddYear ? 'Check the year.' : undefined}
        />
        <Field
          label="Height (hands)"
          keyboardType="decimal-pad"
          value={h.heightHands}
          onChangeText={(v) => set('heightHands', v)}
          placeholder="e.g. 16.2"
        />
      </Columns>
      <Field
        label="Markings"
        optional
        value={h.markings ?? ''}
        onChangeText={(v) => set('markings', v)}
        placeholder="e.g. Star, near hind sock"
      />
      {ids && <IdFields {...form} />}
    </>
  );
}

export function IdFields(form: HorseForm) {
  const set = setter(form);
  return (
    <Columns min={220}>
      <Field label="Microchip number" value={form.h.microchip ?? ''} onChangeText={(v) => set('microchip', v)} />
      <Field
        label="Passport number"
        value={form.h.passportNumber ?? ''}
        onChangeText={(v) => set('passportNumber', v)}
        autoCapitalize="characters"
      />
    </Columns>
  );
}

/** Whose horse it is. Only the yard owner can say. */
export function OwnerField(form: HorseForm) {
  const { db } = useStore();
  const me = useMe();
  const set = setter(form);
  const people = db.users.filter((u) => u.role === 'owner' || u.id === me.id);
  // Two people with the same name are told apart by their email.
  const label = (u: (typeof people)[number]) =>
    u.id === me.id
      ? `${db.yard.name} (yours)`
      : people.some((x) => x.id !== u.id && x.name === u.name)
        ? `${u.name} (${u.email})`
        : u.name;
  const now = people.find((u) => u.id === form.h.ownerId);
  return (
    <Select
      label="Belongs to"
      value={now && label(now)}
      options={people.map(label)}
      onChange={(l) => set('ownerId', people.find((u) => label(u) === l)?.id ?? form.h.ownerId)}
      hint={people.length < 2 ? 'Horse owners can add their own when they join. Send them your yard code.' : undefined}
    />
  );
}

/** Livery, stable and field, which only the yard owner sets, and the turnout routine, which owners can too. */
export function YardFields({ routine = true, ...form }: HorseForm & { routine?: boolean }) {
  const { h, setH } = form;
  const { db } = useStore();
  const me = useMe();
  const set = setter(form);
  const barn = horseBarn(db, h);
  const taken = new Set(db.horses.filter((x) => x.id !== h.id && x.stableId).map((x) => x.stableId));
  // Free stables, only from the chosen barn once one is picked.
  const free = db.stables.filter((s: Stable) => (!taken.has(s.id) || s.id === h.stableId) && (!barn || s.block === barn));
  const existing = db.horses.find((x) => x.id === h.id);
  return (
    <>
      {me.role === 'yard' ? (
        <>
          <Chips label="Livery" options={LIVERIES} value={h.livery} onChange={(v) => set('livery', v as LiveryType)} />
          <Columns min={220}>
            <Select
              label="Barn"
              options={[NOT_SET, ...barnsOf(db)]}
              value={barn ?? NOT_SET}
              onChange={(b) => {
                const next = b === NOT_SET ? undefined : b;
                const stable = db.stables.find((s) => s.id === h.stableId);
                // Moving barn clears a stable that belongs to a different barn.
                setH((x) => ({ ...x, barn: next, stableId: stable && stable.block !== next ? undefined : x.stableId }));
              }}
            />
            <Select
              label="Stable"
              options={[NONE, ...free.map((s) => s.name)]}
              value={db.stables.find((s) => s.id === h.stableId)?.name ?? NONE}
              onChange={(name) => {
                const s = free.find((x) => x.name === name);
                setH((x) => ({ ...x, stableId: s?.id, barn: s ? s.block : x.barn }));
              }}
            />
          </Columns>
          <Select
            label="Turnout field"
            options={[NONE, ...db.paddocks.map((p: Paddock) => p.name)]}
            value={db.paddocks.find((p) => p.id === h.paddockId)?.name ?? NONE}
            onChange={(name) => set('paddockId', db.paddocks.find((p) => p.name === name)?.id)}
          />
        </>
      ) : (
        <Card style={{ paddingVertical: 4, marginBottom: space.lg }}>
          <Facts
            rows={[
              ['Livery', existing?.livery],
              ['Barn', existing && horseBarn(db, existing)],
              ['Stable', db.stables.find((x) => x.id === existing?.stableId)?.name],
              ['Turnout field', db.paddocks.find((x) => x.id === existing?.paddockId)?.name],
            ]}
          />
          <Small style={{ paddingVertical: 10 }}>
            {db.yard.name} sets these. Send them a message if something needs to change.
          </Small>
        </Card>
      )}
      {routine && (
        <>
          <Columns min={140}>
            <Select
              label="Winter turnout"
              options={[NOT_SET, ...TURNOUT_TIMES]}
              value={h.turnoutWinter ?? NOT_SET}
              onChange={(v) => set('turnoutWinter', v === NOT_SET ? undefined : (v as TurnoutTime))}
            />
            <Select
              label="Summer turnout"
              options={[NOT_SET, ...TURNOUT_TIMES]}
              value={h.turnoutSummer ?? NOT_SET}
              onChange={(v) => set('turnoutSummer', v === NOT_SET ? undefined : (v as TurnoutTime))}
            />
          </Columns>
          <TurnoutNotes {...form} />
          <BeddingFields {...form} />
        </>
      )}
    </>
  );
}

export function TurnoutNotes(form: HorseForm) {
  const set = setter(form);
  return (
    <Field
      label="Turnout notes"
      optional
      multiline
      value={form.h.turnout}
      onChangeText={(v) => set('turnout', v)}
      placeholder="e.g. In if it’s very wet. Best out with Duchess."
    />
  );
}

export function BeddingFields(form: HorseForm) {
  const { h } = form;
  const set = setter(form);
  return (
    <>
      <Checkboxes label="Bedding" options={BEDDINGS} value={h.bedding} onChange={(v) => set('bedding', v)} />
      {h.bedding?.includes('Other') && (
        <Field
          label="What other bedding?"
          value={h.beddingOther ?? ''}
          onChangeText={(v) => set('beddingOther', v)}
          placeholder="e.g. Wood pellets, rubber matting"
        />
      )}
    </>
  );
}

export function FeedingFields({ h, setH }: HorseForm) {
  const feed = (patch: Partial<Horse['feeding']>) => setH((p) => ({ ...p, feeding: { ...p.feeding, ...patch } }));
  const forage = h.feeding.forage?.length ? h.feeding.forage.join(' and ').toLowerCase() : 'hay or haylage';
  return (
    <>
      <Field
        label="Morning feed"
        value={h.feeding.am}
        onChangeText={(v) => feed({ am: v })}
        placeholder="e.g. 1 scoop chaff, ½ scoop balancer"
      />
      <Field
        label="Evening feed"
        value={h.feeding.pm}
        onChangeText={(v) => feed({ pm: v })}
        placeholder="e.g. Same as the morning"
      />
      <Checkboxes label="Hay or haylage" options={FORAGES} value={h.feeding.forage} onChange={(v) => feed({ forage: v })} />
      <Field
        label={`How much ${forage}?`}
        value={h.feeding.hay}
        onChangeText={(v) => feed({ hay: v })}
        placeholder="e.g. 1 net morning, 2 at night, soaked"
      />
      <Field
        label="Supplements"
        optional
        value={h.feeding.supplements}
        onChangeText={(v) => feed({ supplements: v })}
        placeholder="e.g. Joint supplement in the morning"
      />
      <Field
        label="Anything else about feeding"
        optional
        multiline
        value={h.feeding.notes}
        onChangeText={(v) => feed({ notes: v })}
      />
    </>
  );
}

export function WormingFields({ h, setH }: HorseForm) {
  const worm = (patch: Partial<NonNullable<Horse['worming']>>) =>
    setH((p) => ({ ...p, worming: { wec: false, ...p.worming, ...patch } }));
  return (
    <>
      <View style={{ marginBottom: space.md }}>
        <Checkbox label="On a worm egg count programme" value={!!h.worming?.wec} onChange={(v) => worm({ wec: v })} />
      </View>
      {h.worming?.wec && (
        <Columns min={220}>
          <DateField
            label="Last egg count"
            value={h.worming.lastWec}
            onChange={(v) => worm({ lastWec: v })}
            onClear={() => worm({ lastWec: undefined })}
          />
          <Field
            label="Result"
            value={h.worming.wecResult ?? ''}
            onChangeText={(v) => worm({ wecResult: v })}
            placeholder="e.g. 50 epg"
          />
        </Columns>
      )}
      <Columns min={220}>
        <DateField
          label="Last wormed"
          value={h.worming?.lastWormed}
          onChange={(v) => worm({ lastWormed: v })}
          onClear={() => worm({ lastWormed: undefined })}
        />
        <Field
          label="Wormer used"
          value={h.worming?.wormer ?? ''}
          onChangeText={(v) => worm({ wormer: v })}
          placeholder="e.g. Equest Pramox"
        />
      </Columns>
    </>
  );
}

export function TackFields({ h, setH, short }: HorseForm & { short?: boolean }) {
  const tack = (patch: Partial<Horse['tack']>) => setH((p) => ({ ...p, tack: { ...p.tack, ...patch } }));
  return (
    <>
      <Field label="Saddle" value={h.tack.saddle} onChangeText={(v) => tack({ saddle: v })} placeholder='e.g. Brown GP, 17.5"' />
      <Columns min={220}>
        <Field
          label="Bridle"
          value={h.tack.bridle}
          onChangeText={(v) => tack({ bridle: v })}
          placeholder="e.g. Brown cavesson, full"
        />
        <Field
          label="Bit"
          value={h.tack.bit}
          onChangeText={(v) => tack({ bit: v })}
          placeholder='e.g. Loose-ring snaffle, 5.5"'
        />
      </Columns>
      <Columns min={220}>
        <Field label="Rugs" value={h.tack.rugs} onChangeText={(v) => tack({ rugs: v })} placeholder="e.g. 100g turnout, fleece" />
        <Field
          label="Rug size"
          value={h.tack.rugSize ?? ''}
          onChangeText={(v) => tack({ rugSize: v })}
          placeholder={'e.g. 6\'3" or 190cm'}
        />
      </Columns>
      {!short && (
        <Columns min={140}>
          <Field label="Boots" value={h.tack.boots} onChangeText={(v) => tack({ boots: v })} placeholder="e.g. Brushing boots" />
          <Field label="Peg number" value={h.tack.peg ?? ''} onChangeText={(v) => tack({ peg: v })} placeholder="e.g. 12" />
        </Columns>
      )}
    </>
  );
}

export function QuirksField(form: HorseForm) {
  const set = setter(form);
  return (
    <Field
      label="Anything the yard team should know"
      multiline
      value={form.h.quirks}
      onChangeText={(v) => set('quirks', v)}
      placeholder="Good to catch, nervous of clippers, allergies, who they can’t go out with…"
    />
  );
}

const PEOPLE: { key: ContactKind; label: string; eg: string }[] = [
  { key: 'vet', label: 'Vet', eg: 'e.g. Ashby Equine Vets' },
  { key: 'farrier', label: 'Farrier', eg: 'e.g. Will Barker' },
  { key: 'physio', label: 'Physio', eg: 'e.g. Jess Morgan' },
  { key: 'dentist', label: 'Dentist', eg: 'e.g. Sam Price' },
];

export function ContactFields({ h, setH, only }: HorseForm & { only?: ContactKind[] }) {
  const contact = (k: ContactKind, patch: Partial<Contact>) =>
    setH((p) => ({ ...p, contacts: { ...p.contacts, [k]: { name: '', phone: '', ...p.contacts?.[k], ...patch } } }));
  return (
    <>
      {PEOPLE.filter((p) => !only || only.includes(p.key)).map(({ key, label, eg }) => (
        <React.Fragment key={key}>
          <Columns min={150}>
            <Field
              label={label === 'Vet' ? 'Vet or practice' : label}
              value={h.contacts?.[key]?.name ?? ''}
              onChangeText={(v) => contact(key, { name: v })}
              placeholder={eg}
              autoCapitalize="words"
            />
            <Field
              label={`${label}’s phone`}
              keyboardType="phone-pad"
              value={h.contacts?.[key]?.phone ?? ''}
              onChangeText={(v) => contact(key, { phone: v })}
              placeholder="e.g. 07700 900123"
            />
          </Columns>
          {key === 'vet' && !only && (
            <Field
              label="Usual vet at the practice"
              optional
              value={h.contacts?.vet?.practice ?? ''}
              onChangeText={(v) => contact('vet', { practice: v })}
              autoCapitalize="words"
            />
          )}
        </React.Fragment>
      ))}
    </>
  );
}

/** Contacts as they should be saved: trimmed, a phone with no name called by its job, and any left blank dropped. */
export function tidyContacts(c: Horse['contacts']): Horse['contacts'] {
  const out: Horse['contacts'] = {};
  for (const { key, label } of PEOPLE) {
    const name = c?.[key]?.name.trim() ?? '';
    const phone = c?.[key]?.phone.trim() ?? '';
    if (name || phone) out[key] = { name: name || label, phone, practice: c?.[key]?.practice?.trim() || undefined };
  }
  return out;
}

export function VetCareFields({ h, ...form }: HorseForm) {
  const set = setter({ h, ...form });
  return (
    <>
      <Toggle
        label="Under vet care"
        value={h.underVetCare}
        onChange={(v) => set('underVetCare', v)}
        hint="Flags it to the yard team wherever this horse is listed."
      />
      {h.underVetCare && (
        <Field
          label="What the yard needs to know"
          multiline
          value={h.vetCareNote ?? ''}
          onChangeText={(v) => set('vetCareNote', v)}
          placeholder="e.g. Box rest. Poultice near fore daily. Vet back on Friday."
        />
      )}
    </>
  );
}

export { VACCINES };
