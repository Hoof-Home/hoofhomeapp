import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { HorsePicker } from '@/components/shared';
import { StoredImage } from '@/components/StoredImage';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Chip,
  Chips,
  Columns,
  DateField,
  Empty,
  Field,
  IconBadge,
  Row,
  Screen,
  Select,
  Small,
  TimeField,
  Toggle,
  confirm,
  styles,
} from '@/components/ui';
import { pickImage } from '@/data/images';
import { goBack } from '@/data/nav';
import { notifyVisits } from '@/data/notify';
import { VACCINES } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import type { DocKind, Horse, Visit, VisitKind } from '@/data/types';
import { addDays, tidyVaccinations, today, uid } from '@/data/util';
import { radius, space } from '@/theme';

type RecordType = 'visit' | 'vaccination' | 'training' | 'document';

/** What each is called when it's added, changed and taken off. */
const WORDS: Record<RecordType, { add: string; change: string; it: string; done: string }> = {
  visit: { add: 'Add a visit', change: 'Change visit', it: 'visit', done: 'Visit added' },
  vaccination: { add: 'Add a vaccination', change: 'Change vaccination', it: 'vaccination', done: 'Vaccination added' },
  training: { add: 'Log a session', change: 'Change session', it: 'session', done: 'Session logged' },
  document: { add: 'Add a document', change: 'Change document', it: 'document', done: 'Document added' },
};

const VISIT_KINDS = ['Vet', 'Farrier', 'Physio', 'Dentist', 'Saddle fitter', 'Other'] as const;
const TRAINING_TYPES = ['Flatwork', 'Jumping', 'Hack', 'Lunge', 'Lesson', 'Groundwork', 'Polework', 'Competition'] as const;
const MINUTES = [20, 30, 45, 60, 90];
const DOC_KINDS: { key: DocKind; label: string }[] = [
  { key: 'passport', label: 'Passport' },
  { key: 'vaccination', label: 'Vaccination record' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'other', label: 'Other' },
];
const CONTACT_FOR: Partial<Record<VisitKind, 'vet' | 'farrier' | 'physio' | 'dentist'>> = {
  Vet: 'vet',
  Farrier: 'farrier',
  Physio: 'physio',
  Dentist: 'dentist',
};

/** One form for the records kept against a horse. With `visit` or `entry` it changes one that's already there. */
function AddRecord() {
  const params = useLocalSearchParams<{ id?: string; type?: RecordType; visit?: string; entry?: string; date?: string }>();
  const type: RecordType = params.type ?? 'visit';
  const words = WORDS[type];
  const { db, mutate } = useStore();
  const me = useMe();
  // Owners can only add records to their own horses.
  const myHorses = me.role === 'yard' ? db.horses : db.horses.filter((h) => h.ownerId === me.id);
  const visit = type === 'visit' && params.visit ? db.visits.find((v) => v.id === params.visit) : undefined;
  const [horseId, setHorseId] = useState<string | undefined>(visit?.horseId ?? params.id ?? myHorses[0]?.id);
  const horse = myHorses.find((h) => h.id === horseId);
  const jab = type === 'vaccination' ? horse?.vaccinations.find((v) => v.id === params.entry) : undefined;
  const session = type === 'training' ? horse?.training.find((x) => x.id === params.entry) : undefined;
  const doc = type === 'document' ? horse?.documents.find((x) => x.id === params.entry) : undefined;
  const old = visit ?? jab ?? session ?? doc;

  const [date, setDate] = useState(old?.date ?? params.date ?? (type === 'visit' ? addDays(today(), 1) : today()));
  const [notes, setNotes] = useState(visit?.notes ?? session?.notes ?? doc?.notes ?? '');
  const [visitKind, setVisitKind] = useState<VisitKind>(visit?.kind ?? 'Farrier');
  const [time, setTime] = useState(visit?.time);
  const [done, setDone] = useState(visit?.done ?? false);
  const [vaccine, setVaccine] = useState<string>(jab?.type ?? VACCINES[0]);
  const [reminder, setReminder] = useState(jab ? !!jab.nextDue : true);
  const [trainType, setTrainType] = useState<string>(session?.type ?? 'Flatwork');
  const [minutes, setMinutes] = useState(session ? String(session.minutes) : '45');
  const [docKind, setDocKind] = useState<DocKind>(doc?.kind ?? 'passport');
  const [title, setTitle] = useState(doc?.title ?? '');
  const [image, setImage] = useState(doc?.image);
  // Whoever usually comes to this horse is filled in until something else is typed.
  const [typed, setTyped] = useState<string | undefined>(
    visit ? (visit.practitioner === visit.kind ? '' : visit.practitioner) : jab ? (jab.vet ?? '') : undefined,
  );
  const usual = horse?.contacts?.[type === 'vaccination' ? 'vet' : (CONTACT_FOR[visitKind] ?? 'vet')]?.name;
  const who = typed ?? (type === 'vaccination' || CONTACT_FOR[visitKind] ? (usual ?? '') : '');

  if (!horse || ((params.entry || params.visit) && !old))
    return (
      <Screen>
        <Stack.Screen options={{ title: words.add }} />
        <Empty
          icon="heart"
          text={myHorses.length ? `This ${words.it} isn’t there any more.` : 'Add a horse first, then its records go here.'}
        />
      </Screen>
    );

  const canSave =
    type === 'visit'
      ? !!who.trim() || visitKind !== 'Other'
      : type === 'document'
        ? !!image || !!title.trim()
        : type === 'training'
          ? Number(minutes) > 0
          : true;

  const moved = !!visit && (visit.date !== date || visit.time !== time || visit.horseId !== horse.id);
  const theirs = horse.ownerId === me.id ? undefined : db.users.find((u) => u.id === horse.ownerId);

  const save = () => {
    if (!canSave) return;
    const note = notes.trim() || undefined;
    mutate((d) => {
      const h = d.horses.find((x) => x.id === horse.id);
      if (!h) return;
      if (type === 'visit') {
        const fields = {
          horseId: h.id,
          kind: visitKind,
          date,
          time,
          practitioner: who.trim() || visitKind,
          notes: note,
          // One that's in the past has happened, and one that's still to come hasn't.
          done: date < today() || (date === today() && done),
        };
        const x = d.visits.find((v) => v.id === visit?.id);
        const v: Visit = x ? Object.assign(x, fields) : { id: uid('vis'), ...fields };
        if (!x) d.visits.push(v);
        // Someone else's horse: its owner hears about it.
        if (!visit || moved) notifyVisits(d, [v], visit ? 'moved' : 'booked', me.id);
      } else if (type === 'vaccination') {
        const fields = {
          type: vaccine,
          date,
          // A date the yard set by hand stays unless the jab itself moved.
          nextDue: reminder ? (jab?.nextDue && jab.date === date ? jab.nextDue : addDays(date, 365)) : undefined,
          vet: who.trim() || undefined,
        };
        const x = h.vaccinations.find((v) => v.id === jab?.id);
        if (x) Object.assign(x, fields);
        else h.vaccinations.push({ id: uid('vac'), ...fields });
        // A new jab replaces an older one of the same vaccine, so that one stops being overdue.
        tidyVaccinations(h);
      } else if (type === 'training') {
        const fields = { date, type: trainType, minutes: Number(minutes) || 0, notes: note };
        const x = h.training.find((v) => v.id === session?.id);
        if (x) Object.assign(x, fields);
        else h.training.push({ id: uid('tr'), ...fields });
      } else {
        const fields = {
          kind: docKind,
          title: title.trim() || DOC_KINDS.find((k) => k.key === docKind)!.label,
          date,
          image,
          notes: note,
        };
        const x = h.documents.find((v) => v.id === doc?.id);
        if (x) Object.assign(x, fields);
        else h.documents.push({ id: uid('doc'), ...fields });
      }
    });
    goBack(`/horse/${horse.id}`);
    const told = type === 'visit' && theirs && date >= today() && !done && (!visit || moved);
    toast(`${old ? 'Saved' : words.done}${told ? `. ${theirs.name.split(' ')[0]} has been told` : ''}`);
  };

  // Visits are taken out of the diary from their own page.
  const remove = () =>
    confirm(
      `Remove this ${words.it} from ${horse.name}?`,
      () => {
        const edit = (f: (h: Horse) => void) =>
          mutate((d) => {
            const h = d.horses.find((x) => x.id === horse.id);
            if (h) f(h);
          });
        edit((h) => {
          h.vaccinations = h.vaccinations.filter((x) => x.id !== jab?.id);
          h.training = h.training.filter((x) => x.id !== session?.id);
          h.documents = h.documents.filter((x) => x.id !== doc?.id);
        });
        goBack(`/horse/${horse.id}`);
        toast(`${words.it[0].toUpperCase()}${words.it.slice(1)} removed`, {
          undo: () =>
            edit((h) => {
              if (jab) h.vaccinations.push(jab);
              if (session) h.training.push(session);
              if (doc) h.documents.push(doc);
            }),
        });
      },
      'Remove',
    );

  return (
    <>
      <Stack.Screen options={{ title: old ? words.change : words.add }} />
      <Screen footer={<Button label={old ? 'Save changes' : 'Save'} onPress={save} disabled={!canSave} />}>
        {params.id || old ? (
          <Small style={{ marginTop: -4, marginBottom: space.lg }}>For {horse.name}</Small>
        ) : myHorses.length > 6 ? (
          <Select
            label="Which horse?"
            options={myHorses.map((h) => h.name)}
            value={horse.name}
            onChange={(n) => setHorseId(myHorses.find((h) => h.name === n)?.id)}
          />
        ) : (
          <HorsePicker horses={myHorses} value={horse.id} onChange={setHorseId} />
        )}

        {type === 'visit' && (
          <>
            <Chips label="Who’s coming?" options={VISIT_KINDS} value={visitKind} onChange={setVisitKind} />
            <Field
              label="Name or practice"
              optional={visitKind !== 'Other'}
              value={who}
              onChangeText={setTyped}
              placeholder="e.g. Dan Hughes"
              autoCapitalize="words"
            />
            <Columns min={220}>
              <DateField label="Date" value={date} onChange={setDate} />
              <TimeField label="Time" value={time} onChange={setTime} />
            </Columns>
            <Field
              label="Notes"
              optional
              multiline
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g. Full set front, needs holding"
            />
            {date === today() && <Toggle label="They’ve already been" value={done} onChange={setDone} />}
          </>
        )}

        {type === 'vaccination' && (
          <>
            <Select
              label="Vaccine"
              options={(VACCINES as readonly string[]).includes(vaccine) ? [...VACCINES] : [vaccine, ...VACCINES]}
              value={vaccine}
              onChange={setVaccine}
            />
            <DateField label="Date given" value={date} onChange={setDate} />
            <Field
              label="Vet"
              optional
              value={who}
              onChangeText={setTyped}
              placeholder="e.g. Ashby Equine Vets"
              autoCapitalize="words"
            />
            <Toggle
              label="Remind me about the booster"
              value={reminder}
              onChange={setReminder}
              hint="It’s due 12 months after this one. You’ll hear in good time."
            />
          </>
        )}

        {type === 'training' && (
          <>
            <Chips
              label="What did you do?"
              options={TRAINING_TYPES}
              value={TRAINING_TYPES.find((t) => t === trainType)}
              onChange={setTrainType}
            />
            <DateField label="Date" value={date} onChange={setDate} />
            <Field
              label="How many minutes?"
              keyboardType="number-pad"
              value={minutes}
              onChangeText={(v) => setMinutes(v.replace(/\D/g, ''))}
              selectTextOnFocus
            />
            <View style={[styles.chipWrap, { marginTop: -6, marginBottom: space.lg }]}>
              {MINUTES.map((m) => (
                <Chip key={m} label={`${m} min`} active={Number(minutes) === m} onPress={() => setMinutes(String(m))} />
              ))}
            </View>
            <Field
              label="How did it go?"
              optional
              multiline
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g. Lovely contact in canter"
            />
          </>
        )}

        {type === 'document' && (
          <>
            {image ? (
              <View style={{ marginBottom: space.lg }}>
                <StoredImage uri={image} style={{ width: '100%', height: 260, borderRadius: radius.md }} resizeMode="cover" />
                <Button
                  small
                  variant="secondary"
                  icon="refresh-cw"
                  label="Choose a different photo"
                  onPress={async () => setImage((await pickImage()) ?? image)}
                  style={{ marginTop: 10, alignSelf: 'flex-start' }}
                />
              </View>
            ) : (
              <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl, marginBottom: space.lg }}>
                <IconBadge name="camera" size={52} />
                <Row style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                  <Button small icon="camera" label="Take a photo" onPress={async () => setImage(await pickImage('camera'))} />
                  <Button
                    small
                    variant="secondary"
                    icon="image"
                    label="Choose a photo"
                    onPress={async () => setImage(await pickImage('library'))}
                  />
                </Row>
                <Small style={{ textAlign: 'center', maxWidth: 300 }}>
                  For a passport, take each page you’ll need: ID, vaccinations and the medication section.
                </Small>
              </Card>
            )}
            <Chips
              label="What is it?"
              options={DOC_KINDS.map((k) => k.label)}
              value={DOC_KINDS.find((k) => k.key === docKind)?.label}
              onChange={(l) => setDocKind(DOC_KINDS.find((k) => k.label === l)!.key)}
            />
            <Field label="Title" optional value={title} onChangeText={setTitle} placeholder="e.g. Passport, ID pages" />
            <DateField label="Date" value={date} onChange={setDate} />
            <Field label="Notes" optional multiline value={notes} onChangeText={setNotes} />
          </>
        )}

        {old && !visit && (
          <Button
            variant="danger"
            icon="trash-2"
            label={`Remove this ${words.it}`}
            onPress={remove}
            style={{ marginTop: space.sm }}
          />
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'owner'], AddRecord);
