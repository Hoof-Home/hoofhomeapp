import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { Button, Columns, DateField, Field, LinkText, NameList, Screen, Select, TimeField, Toggle } from '@/components/ui';
import { on } from '@/data/features';
import { goBack } from '@/data/nav';
import { useStore } from '@/data/store';
import { DEFAULT_EVENT_KINDS, type YardEvent } from '@/data/types';
import { addDays, eventTime, formatDate, today, uid } from '@/data/util';

const NO_ARENA = 'No arena';

/** Puts something in the yard diary, or changes it. The yard can tell everyone at the same time. */
function EditEvent() {
  const { id, date } = useLocalSearchParams<{ id?: string; date?: string }>();
  const { db, mutate, me } = useStore();
  const existing = db.events.find((e) => e.id === id);
  const kinds = db.yard.eventKinds?.length ? db.yard.eventKinds : [...DEFAULT_EVENT_KINDS];
  const [e, setE] = useState<YardEvent>(
    () =>
      existing ?? {
        id: uid('e'),
        title: '',
        kind: kinds[0] ?? 'Yard',
        date: date ?? addDays(today(), 7),
        time: '10:00',
        location: db.yard.name,
        description: '',
      },
  );
  const [announce, setAnnounce] = useState(!existing);
  const [editingTypes, setEditingTypes] = useState(false);
  const set = <K extends keyof YardEvent>(k: K, v: YardEvent[K]) => setE((p) => ({ ...p, [k]: v }));
  const endOk = !e.endTime || !e.time || e.endTime.padStart(5, '0') > e.time.padStart(5, '0');
  const canSave = !!e.title.trim() && endOk;

  // Only through what the yard has switched on.
  const board = on(db, 'noticeboard');
  const chat = on(db, 'messages');

  const save = () => {
    if (!canSave) return;
    const now = new Date().toISOString();
    const clean: YardEvent = {
      ...e,
      title: e.title.trim(),
      location: e.location?.trim() || undefined,
      description: e.description?.trim() || undefined,
    };
    const tell = announce && (board || chat);
    mutate((d) => {
      const i = d.events.findIndex((x) => x.id === clean.id);
      if (i >= 0) d.events[i] = clean;
      else d.events.push(clean);
      if (!tell || !me) return;
      const when = eventTime(clean);
      if (board)
        d.updates.push({
          id: uid('up'),
          title: clean.title,
          body: `${clean.kind} on ${formatDate(clean.date, { year: true })}${when ? `, ${when}` : ''}${clean.arena ? ` in the ${clean.arena.toLowerCase()}` : ''}. ${clean.description ?? ''}`.trim(),
          date: today(),
          pinned: false,
        });
      if (chat)
        for (const t of d.threads) {
          t.messages.push({
            id: uid('m'),
            fromId: me.id,
            body: `New in the yard diary: ${clean.title}, ${formatDate(clean.date)}${when ? `, ${when}` : ''}`,
            at: now,
            broadcast: true,
          });
          t.lastReadByYard = now;
        }
    });
    goBack();
    toast(existing ? 'Saved' : tell ? 'In the diary, and everyone’s been told' : 'In the diary');
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Change event' : 'Add an event' }} />
      <Screen footer={<Button label={existing ? 'Save changes' : 'Add to the diary'} onPress={save} disabled={!canSave} />}>
        <Field
          label="What’s on?"
          value={e.title}
          onChangeText={(v) => set('title', v)}
          placeholder="e.g. Christmas show jumping"
          autoCapitalize="sentences"
        />
        <Select
          label="Type"
          value={e.kind}
          options={kinds.includes(e.kind) ? kinds : [e.kind, ...kinds]}
          onChange={(v) => set('kind', v)}
        />
        <LinkText
          label="Change the list of types"
          onPress={() => setEditingTypes(true)}
          style={{ alignSelf: 'flex-start', marginTop: -12, marginBottom: 10 }}
        />
        <DateField label="Date" value={e.date} onChange={(v) => set('date', v)} />
        <Columns min={140}>
          <TimeField label="Starts" value={e.time} onChange={(v) => set('time', v)} />
          <TimeField
            label="Ends"
            value={e.endTime}
            onChange={(v) => set('endTime', v)}
            problem={endOk ? undefined : 'Needs to be after the start.'}
          />
        </Columns>
        {db.yard.arenas.length > 0 && (
          <Select
            label="Arena"
            value={e.arena ?? NO_ARENA}
            options={[NO_ARENA, ...db.yard.arenas]}
            onChange={(v) => set('arena', v === NO_ARENA ? undefined : v)}
            hint={e.arena ? 'It shows as taken in the arena diary.' : undefined}
          />
        )}
        <Field label="Where" optional value={e.location ?? ''} onChangeText={(v) => set('location', v)} />
        <Field
          label="Details"
          optional
          multiline
          value={e.description ?? ''}
          onChangeText={(v) => set('description', v)}
          placeholder="Classes, prices, what to bring…"
        />
        {!existing && (board || chat) && (
          <Toggle
            label="Tell everyone"
            value={announce}
            onChange={setAnnounce}
            hint={
              board && chat
                ? 'Goes on the noticeboard, and to each horse owner as a message.'
                : board
                  ? 'Goes on the noticeboard.'
                  : 'Goes to each horse owner as a message.'
            }
          />
        )}
      </Screen>
      {editingTypes && (
        <Sheet
          onClose={() => setEditingTypes(false)}
          title="Types of event"
          note="Rename one and its events change with it. Take one off and its events stay as they are."
          footer={<Button label="Done" onPress={() => setEditingTypes(false)} />}
        >
          <NameList
            label=""
            items={kinds}
            onChange={(next) => mutate((d) => void (d.yard.eventKinds = next.length ? next : [...DEFAULT_EVENT_KINDS]))}
            onRename={(from, to) => {
              mutate((d) => {
                d.yard.eventKinds = kinds.map((k) => (k === from ? to : k));
                for (const x of d.events) if (x.kind === from) x.kind = to;
              });
              if (e.kind === from) set('kind', to);
            }}
            placeholder="e.g. Fun ride, Talk"
          />
        </Sheet>
      )}
    </>
  );
}

export default only(['yard'], EditEvent, 'events');
