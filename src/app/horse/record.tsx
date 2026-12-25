import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Button, Chips, DateField, Field, Row, Screen, Section, Small, Spacer, Toggle } from '@/components/ui';
import { pickImage } from '@/data/images';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import type { DocKind, VisitKind } from '@/data/types';
import { addDays, tidyVaccinations, today, uid } from '@/data/util';
import { radius, space } from '@/theme';
import { only } from '@/components/guards';
import { StoredImage } from '@/components/StoredImage';

type RecordType = 'visit' | 'vaccination' | 'training' | 'document';

const TITLES: Record<RecordType, string> = {
  visit: 'Add a visit',
  vaccination: 'Add a vaccination',
  training: 'Log a session',
  document: 'Upload a document',
};

const VISIT_KINDS = ['Vet', 'Farrier', 'Physio', 'Dentist', 'Saddle fitter', 'Other'] as const;
const TRAINING_TYPES = ['Flatwork', 'Jumping', 'Hack', 'Lunge', 'Lesson', 'Groundwork', 'Polework', 'Competition'] as const;
const VACC_TYPES = ['Equine flu & tetanus', 'Equine flu', 'Tetanus', 'Herpes (EHV)', 'Strangles'] as const;
const DOC_KINDS = [
  { key: 'passport', label: 'Passport' },
  { key: 'vaccination', label: 'Vaccination record' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'other', label: 'Other' },
] as const;

/** One form for the records kept against a horse. */
function AddRecord() {
  const params = useLocalSearchParams<{ id?: string; type: RecordType; visit?: string; date?: string }>();
  const type = (params.type ?? 'visit') as RecordType;
  const { db, mutate } = useStore();
  const me = useMe();
  const myHorses = me.role === 'yard' ? db.horses : db.horses.filter((h) => h.ownerId === me.id);
  // Changing a visit already in the diary.
  const editing = type === 'visit' && params.visit ? db.visits.find((v) => v.id === params.visit) : undefined;
  const [horseId, setHorseId] = useState<string | undefined>(editing?.horseId ?? params.id ?? myHorses[0]?.id);

  const [date, setDate] = useState(editing?.date ?? params.date ?? (type === 'visit' ? addDays(today(), 1) : today()));
  const [text1, setText1] = useState(editing && editing.practitioner !== editing.kind ? editing.practitioner : ''); // practitioner / vet / title
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [time, setTime] = useState(editing?.time ?? '');
  const [visitKind, setVisitKind] = useState<VisitKind>(editing?.kind ?? 'Farrier');
  const [vaccType, setVaccType] = useState<string>('Equine flu & tetanus');
  const [nextDueSet, setNextDueSet] = useState(true);
  const [trainType, setTrainType] = useState<string>('Flatwork');
  const [minutes, setMinutes] = useState('45');
  const [docKind, setDocKind] = useState<DocKind>('passport');
  const [image, setImage] = useState<string | undefined>();
  const [done, setDone] = useState(editing?.done ?? false);

  // Owners can only add records to their own horses.
  const horse = myHorses.find((h) => h.id === horseId);

  const canSave =
    !!horse &&
    (type === 'visit' ? !!text1.trim() || visitKind !== 'Other' : type === 'document' ? !!image || !!text1.trim() : true);

  const save = () => {
    if (!horse) return;
    mutate((d) => {
      const h = d.horses.find((x) => x.id === horse.id)!;
      const old = editing && d.visits.find((v) => v.id === editing.id);
      if (old) {
        Object.assign(old, {
          horseId: h.id,
          kind: visitKind,
          date,
          time: time.trim() || undefined,
          practitioner: text1.trim() || visitKind,
          notes: notes.trim() || undefined,
          done,
        });
      } else if (type === 'visit') {
        d.visits.push({
          id: uid('vis'),
          horseId: h.id,
          kind: visitKind,
          date,
          time: time.trim() || undefined,
          practitioner: text1.trim() || visitKind,
          notes: notes.trim() || undefined,
          done,
        });
      } else if (type === 'vaccination') {
        h.vaccinations.push({
          id: uid('vac'),
          type: vaccType,
          date,
          nextDue: nextDueSet ? addDays(date, 365) : undefined,
          vet: text1.trim() || undefined,
        });
        // A new jab replaces an older one of the same vaccine, so that one stops being overdue.
        tidyVaccinations(h);
      } else if (type === 'training') {
        h.training.push({
          id: uid('tr'),
          date,
          type: trainType,
          minutes: Number(minutes) || 0,
          notes: notes.trim() || undefined,
        });
      } else {
        h.documents.push({
          id: uid('doc'),
          kind: docKind,
          title: text1.trim() || DOC_KINDS.find((k) => k.key === docKind)!.label,
          date,
          image,
          notes: notes.trim() || undefined,
        });
      }
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: editing ? 'Change visit' : TITLES[type] }} />
      <Screen>
        {!params.id && !editing && myHorses.length > 1 && (
          <Chips
            label="Horse"
            options={myHorses.map((h) => h.name)}
            value={horse?.name}
            onChange={(n) => setHorseId(myHorses.find((h) => h.name === n)?.id)}
          />
        )}

        {type === 'visit' && (
          <Section title={`Visit for ${horse?.name ?? ''}`}>
            <Chips label="Who's coming" options={VISIT_KINDS} value={visitKind} onChange={setVisitKind} />
            <Field label="Name or practice" value={text1} onChangeText={setText1} placeholder="e.g. Dan Hughes" />
            <DateField label="Date" value={date} onChange={setDate} />
            <Field label="Time" value={time} onChangeText={setTime} placeholder="e.g. 09:30" />
            <Field
              label="Notes"
              multiline
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g. Full set front, needs holding"
            />
            <Toggle label="Already happened" value={done} onChange={setDone} />
          </Section>
        )}

        {type === 'vaccination' && (
          <Section title={`Vaccination for ${horse?.name ?? ''}`}>
            <Chips label="Vaccine" options={VACC_TYPES} value={VACC_TYPES.find((v) => v === vaccType)} onChange={setVaccType} />
            <DateField label="Date given" value={date} onChange={setDate} />
            <Field label="Vet" value={text1} onChangeText={setText1} placeholder="e.g. Ashby Equine Vets" />
            <Toggle
              label="Booster due in 12 months"
              value={nextDueSet}
              onChange={setNextDueSet}
              hint="You'll see a reminder as it gets close."
            />
          </Section>
        )}

        {type === 'training' && (
          <Section title={`Session for ${horse?.name ?? ''}`}>
            <Chips
              label="Type"
              options={TRAINING_TYPES}
              value={TRAINING_TYPES.find((t) => t === trainType)}
              onChange={setTrainType}
            />
            <DateField label="Date" value={date} onChange={setDate} />
            <Field
              label="Minutes"
              keyboardType="number-pad"
              value={minutes}
              onChangeText={(v) => setMinutes(v.replace(/\D/g, ''))}
            />
            <Field label="How did it go?" multiline value={notes} onChangeText={setNotes} />
          </Section>
        )}

        {type === 'document' && (
          <Section title={`Document for ${horse?.name ?? ''}`}>
            <Chips
              label="Type"
              options={DOC_KINDS.map((k) => k.label)}
              value={DOC_KINDS.find((k) => k.key === docKind)?.label}
              onChange={(l) => setDocKind(DOC_KINDS.find((k) => k.label === l)!.key)}
            />
            <Field label="Title" value={text1} onChangeText={setText1} placeholder="e.g. Passport — ID pages" />
            <DateField label="Date" value={date} onChange={setDate} />
            {image ? (
              <View style={{ marginBottom: space.md }}>
                <StoredImage uri={image} style={{ width: '100%', height: 240, borderRadius: radius.md }} resizeMode="cover" />
                <Spacer h={space.sm} />
                <Button
                  small
                  variant="secondary"
                  label="Choose a different photo"
                  onPress={async () => setImage((await pickImage()) ?? image)}
                />
              </View>
            ) : (
              <Row style={{ marginBottom: space.md }}>
                <Button
                  icon="image"
                  variant="secondary"
                  label="Choose photo"
                  onPress={async () => setImage(await pickImage('library'))}
                />
                <Button
                  icon="camera"
                  variant="secondary"
                  label="Take photo"
                  onPress={async () => setImage(await pickImage('camera'))}
                />
              </Row>
            )}
            <Field label="Notes" multiline value={notes} onChangeText={setNotes} />
            <Small>Tip: photograph each passport page you'll need — ID, vaccinations and the medication section.</Small>
          </Section>
        )}

        <Button label="Save" onPress={save} disabled={!canSave} />
      </Screen>
    </>
  );
}

export default only(['yard', 'owner'], AddRecord);
