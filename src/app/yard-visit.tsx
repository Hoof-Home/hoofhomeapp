import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import { MoreMenu } from '@/components/MoreMenu';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Chips,
  Columns,
  DateField,
  Empty,
  Facts,
  Field,
  HorseAvatar,
  ListItem,
  Pill,
  Row,
  Screen,
  Section,
  Strong,
  TimeField,
  confirm,
  dateInWords,
} from '@/components/ui';
import { goBack } from '@/data/nav';
import { notifyVisits, notifyYardVisit, visitBackOn } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { DB, Horse, Visit, VisitKind, YardVisit } from '@/data/types';
import { addDays, isYardSide, today, uid } from '@/data/util';

const VISIT_KINDS = ['Vet', 'Farrier', 'Physio', 'Dentist', 'Saddle fitter', 'Other'] as const;

/** The per-horse visits that hang off a yard visit. */
function linkedVisits(d: DB, id: string) {
  return d.visits.filter((v) => v.yardVisitId === id);
}
const horseOf = (d: DB, v: Visit) => d.horses.find((h) => h.id === v.horseId);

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
        <Empty icon="calendar" text="This visit isn’t in the diary any more." />
      </Screen>
    );
  if (!yv || edit) return <VisitForm existing={yv} day={date} />;
  return <VisitDetails yv={yv} />;
}

/* ---------- Adding or changing a visit (yard owner) ---------- */

function VisitForm({ existing, day }: { existing?: YardVisit; day?: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const [kind, setKind] = useState<VisitKind>(existing?.kind ?? 'Farrier');
  const [practitioner, setPractitioner] = useState(
    existing?.practitioner === existing?.kind ? '' : (existing?.practitioner ?? ''),
  );
  const [date, setDate] = useState(existing?.date ?? day ?? addDays(today(), 1));
  const [time, setTime] = useState(existing?.time);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  if (me.role !== 'yard')
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Visit' }} />
        <Empty icon="calendar" text="Only the yard owner can add visits to the yard diary." />
      </Screen>
    );

  const save = () => {
    const fields = { kind, date, time, practitioner: practitioner.trim() || kind, notes: notes.trim() || undefined };
    const moved = !!existing && (existing.date !== date || existing.time !== time);
    const someoneOn = !!existing && linkedVisits(db, existing.id).some((v) => !v.done && horseOf(db, v)?.ownerId !== me.id);
    mutate((d) => {
      d.yardVisits ??= [];
      if (existing) {
        const x = d.yardVisits.find((y) => y.id === existing.id);
        if (!x) return;
        Object.assign(x, fields);
        // Keep the horses already added in step with the new day and time.
        const coming = linkedVisits(d, x.id).filter((v) => !v.done);
        for (const v of coming) Object.assign(v, { kind, date, time: fields.time, practitioner: fields.practitioner });
        if (moved) notifyVisits(d, coming, 'moved', me.id);
      } else {
        const yv: YardVisit = { id: uid('yv'), ...fields };
        d.yardVisits.push(yv);
        notifyYardVisit(d, yv);
      }
    });
    goBack('/yard/diary');
    toast(
      !existing
        ? 'In the diary. Your horse owners have been told'
        : moved && someoneOn
          ? 'Saved. The owners with horses on it have been told'
          : 'Saved',
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Change visit' : 'Add a visit' }} />
      <Screen footer={<Button label={existing ? 'Save changes' : 'Add to the diary'} onPress={save} />}>
        {!existing && (
          <Body muted style={{ marginBottom: 18 }}>
            This goes in everyone’s diary. Horse owners get a message, and add their own horses if they need seeing.
          </Body>
        )}
        <Chips label="Who’s coming?" options={VISIT_KINDS} value={kind} onChange={setKind} />
        <Field
          label="Name or practice"
          optional
          value={practitioner}
          onChangeText={setPractitioner}
          placeholder="e.g. Dan Hughes"
          autoCapitalize="words"
        />
        <Columns min={220}>
          <DateField label="Date" value={date} onChange={setDate} />
          <TimeField label="Time" value={time} onChange={setTime} />
        </Columns>
        <Field label="Notes" optional multiline value={notes} onChangeText={setNotes} placeholder="e.g. Can do up to 8 horses" />
      </Screen>
    </>
  );
}

/* ---------- One visit: who's coming, and which horses ---------- */

function VisitDetails({ yv }: { yv: YardVisit }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const [note, setNote] = useState('');
  const linked = linkedVisits(db, yv.id);
  const myHorses = db.horses.filter((h) => h.ownerId === me.id);
  const past = yv.date < today();
  const who = yv.kind === 'Other' ? 'visit' : yv.kind.toLowerCase();
  const waiting = myHorses.filter((h) => !linked.some((v) => v.horseId === h.id));
  // Whether anyone else has a horse on it, so needs telling if it's called off.
  const tell = !past && linked.some((v) => !v.done && horseOf(db, v)?.ownerId !== me.id);

  const addHorse = (horse: Horse) => {
    mutate((d) => {
      if (linkedVisits(d, yv.id).some((v) => v.horseId === horse.id)) return;
      d.visits.push({
        id: uid('vis'),
        horseId: horse.id,
        kind: yv.kind,
        date: yv.date,
        time: yv.time,
        practitioner: yv.practitioner,
        notes: note.trim() || undefined,
        done: false,
        yardVisitId: yv.id,
      });
    });
    setNote('');
    toast(`${horse.name} added`);
  };
  const removeHorse = (was: Visit, horse?: Horse) => {
    const owner = horse && horse.ownerId !== me.id ? db.users.find((u) => u.id === horse.ownerId) : undefined;
    mutate((d) => {
      notifyVisits(d, [was], 'off', me.id);
      d.visits = d.visits.filter((v) => v.id !== was.id);
    });
    toast(`${horse?.name ?? 'Horse'} taken off${owner ? `. ${owner.name.split(' ')[0]} has been told` : ''}`, {
      undo: () =>
        mutate((d) => {
          d.visits.push(was);
          visitBackOn(d, [was]);
        }),
    });
  };
  const deleteVisit = () =>
    confirm(
      linked.length
        ? `Delete this visit? The ${linked.length === 1 ? 'horse' : `${linked.length} horses`} added to it ${linked.length === 1 ? 'comes' : 'come'} off too${tell ? ', and their owners are told' : ''}.`
        : 'Delete this visit?',
      () => {
        mutate((d) => {
          notifyVisits(d, linkedVisits(d, yv.id), 'off', me.id);
          d.yardVisits = (d.yardVisits ?? []).filter((x) => x.id !== yv.id);
          // Visits that have happened stay on the horse's record; the rest go.
          d.visits = d.visits.filter((v) => v.yardVisitId !== yv.id || v.done);
          for (const v of d.visits) if (v.yardVisitId === yv.id) v.yardVisitId = undefined;
        });
        goBack('/yard/diary');
        toast(tell ? 'Visit deleted. The owners have been told' : 'Visit deleted', {
          undo: () =>
            mutate((d) => {
              (d.yardVisits ??= []).push(yv);
              for (const was of linked) {
                const v = d.visits.find((x) => x.id === was.id);
                if (v) v.yardVisitId = yv.id;
                else d.visits.push(was);
              }
              visitBackOn(d, linked);
            }),
        });
      },
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: yv.kind === 'Other' ? 'Yard visit' : `${yv.kind} visit`,
          headerRight:
            me.role === 'yard'
              ? () => (
                  <MoreMenu
                    title={yv.kind === 'Other' ? 'Yard visit' : `${yv.kind} visit`}
                    label="More for this visit"
                    items={[
                      {
                        icon: 'edit-2',
                        label: 'Change this visit',
                        hint: 'The horses added move with it',
                        onPress: () => router.push({ pathname: '/yard-visit', params: { id: yv.id, edit: '1' } }),
                      },
                      { icon: 'trash-2', label: 'Delete this visit', danger: true, onPress: deleteVisit },
                    ]}
                  />
                )
              : undefined,
        }}
      />
      <Screen>
        <Card style={{ paddingVertical: 6, marginBottom: 28 }}>
          <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
            <Strong>{dateInWords(yv.date)}</Strong>
            <Pill tone={past ? 'moss' : 'saddle'} label={past ? 'Been' : 'Booked'} />
          </Row>
          <Facts
            rows={
              [
                ['Time', yv.time],
                [yv.kind === 'Other' ? 'Who' : yv.kind, yv.practitioner !== yv.kind && yv.practitioner],
                ['Notes', yv.notes],
              ].filter(([, x]) => x) as [string, string][]
            }
          />
        </Card>

        {myHorses.length > 0 && (
          <Section title={me.role === 'yard' ? 'Your own horses' : 'Do yours need seeing?'}>
            {!past && waiting.length > 0 && (
              <Field
                label={`Note for the ${who}`}
                optional
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Front shoes only"
              />
            )}
            <Card style={{ paddingVertical: 4 }}>
              {myHorses.map((h, i) => {
                const v = linked.find((x) => x.horseId === h.id);
                return (
                  <ListItem
                    key={h.id}
                    last={i === myHorses.length - 1}
                    title={h.name}
                    subtitle={v ? ['Added', v.notes].filter(Boolean).join(' · ') : past ? 'Not seen' : undefined}
                    left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={40} />}
                    onPress={v ? () => router.push({ pathname: '/visit', params: { id: v.id } }) : undefined}
                    side={
                      past ? undefined : v ? (
                        <Button small variant="ghost" label="Remove" onPress={() => removeHorse(v, h)} />
                      ) : (
                        <Button small icon="plus" label="Add" onPress={() => addHorse(h)} />
                      )
                    }
                  />
                );
              })}
            </Card>
          </Section>
        )}

        {isYardSide(me.role) && (
          <Section title={linked.length ? `Horses to see (${linked.length})` : 'Horses to see'}>
            <Card style={{ paddingVertical: 4 }}>
              {linked.length === 0 && (
                <Empty
                  icon="heart"
                  text={past ? 'No horses were added.' : 'None yet. Owners add their own horses, and they show here.'}
                />
              )}
              {linked.map((v, i) => {
                const horse = horseOf(db, v);
                const owner = db.users.find((u) => u.id === horse?.ownerId);
                return (
                  <ListItem
                    key={v.id}
                    last={i === linked.length - 1}
                    title={horse?.name ?? 'Horse'}
                    subtitle={[owner?.name, v.notes, v.paymentProof && 'Paid ✓'].filter(Boolean).join(' · ')}
                    left={horse && <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={40} />}
                    onPress={() => router.push({ pathname: '/visit', params: { id: v.id } })}
                    side={
                      me.role === 'yard' && !past && horse?.ownerId !== me.id ? (
                        <Button small variant="ghost" label="Remove" onPress={() => removeHorse(v, horse)} />
                      ) : undefined
                    }
                  />
                );
              })}
            </Card>
          </Section>
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'staff', 'owner'], YardVisitScreen);
