import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import {
  Body,
  Button,
  Card,
  Chips,
  DateField,
  Empty,
  Eyebrow,
  Field,
  KeyValue,
  ListItem,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  confirm,
} from '@/components/ui';
import { goBack } from '@/data/nav';
import { notifyYardVisit } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { DB, VisitKind, YardVisit } from '@/data/types';
import { addDays, formatDate, relativeDay, today, uid } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const VISIT_KINDS = ['Vet', 'Farrier', 'Physio', 'Dentist', 'Saddle fitter', 'Other'] as const;

/** The per-horse visits that hang off a yard visit. */
function linkedVisits(d: DB, id: string) {
  return d.visits.filter((v) => v.yardVisitId === id);
}

/**
 * A vet, farrier or other visit the yard has booked. The yard owner puts it in the diary without any
 * horses; horse owners (and the yard owner, for their own horses) then add the horses that need seeing.
 */
function YardVisitScreen() {
  const { id, edit, date } = useLocalSearchParams<{ id?: string; edit?: string; date?: string }>();
  const { db } = useStore();
  const yv = id ? (db.yardVisits ?? []).find((x) => x.id === id) : undefined;
  if (id && !yv)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Visit' }} />
        <Empty icon="calendar" text="This visit isn't in the diary any more." />
      </Screen>
    );
  if (!yv || edit) return <VisitForm existing={yv} day={date} />;
  return <VisitDetails yv={yv} />;
}

/* ---------- Adding or changing a visit (yard owner) ---------- */

function VisitForm({ existing, day }: { existing?: YardVisit; day?: string }) {
  const { mutate } = useStore();
  const me = useMe();
  const [kind, setKind] = useState<VisitKind>(existing?.kind ?? 'Farrier');
  const [practitioner, setPractitioner] = useState(existing?.practitioner === existing?.kind ? '' : (existing?.practitioner ?? ''));
  const [date, setDate] = useState(existing?.date ?? day ?? addDays(today(), 1));
  const [time, setTime] = useState(existing?.time ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');

  if (me.role !== 'yard')
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Visit' }} />
        <Empty icon="calendar" text="Only the yard owner can add visits to the yard diary." />
      </Screen>
    );

  const save = () => {
    const fields = {
      kind,
      date,
      time: time.trim() || undefined,
      practitioner: practitioner.trim() || kind,
      notes: notes.trim() || undefined,
    };
    mutate((d) => {
      d.yardVisits ??= [];
      if (existing) {
        const x = d.yardVisits.find((y) => y.id === existing.id);
        if (!x) return;
        Object.assign(x, fields);
        // Keep the horses already added in step with the new day and time.
        for (const v of linkedVisits(d, x.id))
          if (!v.done) Object.assign(v, { kind, date, time: fields.time, practitioner: fields.practitioner });
      } else {
        const yv: YardVisit = { id: uid('yv'), ...fields };
        d.yardVisits.push(yv);
        notifyYardVisit(d, yv);
      }
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Change visit' : 'Add a visit' }} />
      <Screen>
        <Section title="Who's coming to the yard">
          <Chips label="Visit" options={VISIT_KINDS} value={kind} onChange={setKind} />
          <Field label="Name or practice" value={practitioner} onChangeText={setPractitioner} placeholder="e.g. Dan Hughes" />
          <DateField label="Date" value={date} onChange={setDate} />
          <Field label="Time" value={time} onChangeText={setTime} placeholder="e.g. 09:30" />
          <Field label="Notes" multiline value={notes} onChangeText={setNotes} placeholder="e.g. Can do up to 8 horses" />
        </Section>
        {!existing && (
          <Small style={{ marginBottom: space.lg }}>
            This goes in the yard diary. Horse owners get a message and can add their own horses. You can add yours
            once it&apos;s saved.
          </Small>
        )}
        <Button label={existing ? 'Save changes' : 'Add to diary'} onPress={save} />
      </Screen>
    </>
  );
}

/* ---------- One visit: who's coming, and which horses ---------- */

function VisitDetails({ yv }: { yv: YardVisit }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const [note, setNote] = useState('');
  const yardSide = me.role === 'yard' || me.role === 'staff';
  const linked = linkedVisits(db, yv.id);
  const myHorses = db.horses.filter((h) => h.ownerId === me.id);
  const past = yv.date < today();

  const addHorse = (horseId: string) =>
    mutate((d) => {
      if (linkedVisits(d, yv.id).some((v) => v.horseId === horseId)) return;
      d.visits.push({
        id: uid('vis'),
        horseId,
        kind: yv.kind,
        date: yv.date,
        time: yv.time,
        practitioner: yv.practitioner,
        notes: note.trim() || undefined,
        done: false,
        yardVisitId: yv.id,
      });
    });
  const removeHorse = (visitId: string, name: string) =>
    confirm(`Take ${name} off this visit?`, () => mutate((d) => void (d.visits = d.visits.filter((v) => v.id !== visitId))), 'Remove');
  const deleteVisit = () =>
    confirm(
      linked.length ? `Delete this visit? The ${linked.length} horse${linked.length === 1 ? '' : 's'} added come off it too.` : 'Delete this visit?',
      () => {
        mutate((d) => {
          d.yardVisits = (d.yardVisits ?? []).filter((x) => x.id !== yv.id);
          // Visits that have happened stay on the horse's record; the rest go.
          d.visits = d.visits.filter((v) => v.yardVisitId !== yv.id || v.done);
          for (const v of d.visits) if (v.yardVisitId === yv.id) v.yardVisitId = undefined;
        });
        goBack();
      },
    );

  return (
    <>
      <Stack.Screen options={{ title: `${yv.kind} visit` }} />
      <Screen>
        <Card>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 17, color: colors.ink }}>{yv.kind} at the yard</Text>
              <Small>
                {relativeDay(yv.date)}
                {yv.time ? ` at ${yv.time}` : ''}
              </Small>
            </View>
            <Pill tone={past ? 'moss' : 'saddle'} label={past ? 'Been' : 'Booked'} />
          </Row>
          <Spacer h={space.md} />
          <KeyValue label="Date" value={formatDate(yv.date, { year: true })} />
          {yv.practitioner !== yv.kind && <KeyValue label={yv.kind} value={yv.practitioner} />}
          {!!yv.notes && <KeyValue label="Notes" value={yv.notes} last />}
        </Card>
        <Spacer h={space.lg} />

        {myHorses.length > 0 && (
          <>
            <Eyebrow style={{ marginBottom: space.sm }}>{me.role === 'yard' ? 'Your own horses' : 'Your horses'}</Eyebrow>
            <Card>
              {!past && (
                <>
                  <Body muted>Add any of your horses that need seeing.</Body>
                  <Spacer h={space.sm} />
                  <Field
                    label={`Note for the ${yv.kind.toLowerCase()} (optional)`}
                    value={note}
                    onChangeText={setNote}
                    placeholder="e.g. Front shoes only"
                  />
                </>
              )}
              {myHorses.map((h, i) => {
                const v = linked.find((x) => x.horseId === h.id);
                return (
                  <ListItem
                    key={h.id}
                    last={i === myHorses.length - 1}
                    title={h.name}
                    subtitle={v ? (v.notes ? `Added · ${v.notes}` : 'Added') : past ? 'Not added' : undefined}
                    onPress={v ? () => router.push({ pathname: '/visit', params: { id: v.id } }) : undefined}
                    right={
                      past ? undefined : v ? (
                        <Button small variant="ghost" label="Remove" onPress={() => removeHorse(v.id, h.name)} />
                      ) : (
                        <Button small icon="plus" label="Add" onPress={() => addHorse(h.id)} />
                      )
                    }
                  />
                );
              })}
            </Card>
            <Spacer h={space.lg} />
          </>
        )}

        {yardSide && (
          <>
            <Eyebrow style={{ marginBottom: space.sm }}>
              {linked.length ? `Horses added (${linked.length})` : 'Horses added'}
            </Eyebrow>
            <Card>
              {linked.length === 0 && <Body muted>No horses added yet. Owners add their own horses to this visit.</Body>}
              {linked.map((v, i) => {
                const horse = db.horses.find((h) => h.id === v.horseId);
                const owner = db.users.find((u) => u.id === horse?.ownerId);
                return (
                  <ListItem
                    key={v.id}
                    last={i === linked.length - 1}
                    title={horse?.name ?? 'Horse'}
                    subtitle={[owner?.name, v.notes, v.done ? 'Done' : undefined, v.paymentProof ? 'Paid ✓' : undefined]
                      .filter(Boolean)
                      .join(' · ')}
                    onPress={() => router.push({ pathname: '/visit', params: { id: v.id } })}
                    right={
                      me.role === 'yard' ? (
                        <Button small variant="ghost" label="Remove" onPress={() => removeHorse(v.id, horse?.name ?? 'this horse')} />
                      ) : undefined
                    }
                  />
                );
              })}
            </Card>
            <Spacer h={space.lg} />
          </>
        )}

        {me.role === 'yard' && (
          <Row style={{ flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              icon="edit-2"
              label="Change"
              onPress={() => router.push({ pathname: '/yard-visit', params: { id: yv.id, edit: '1' } })}
            />
            <Button variant="danger" icon="trash-2" label="Delete visit" onPress={deleteVisit} />
          </Row>
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'staff', 'owner'], YardVisitScreen);
