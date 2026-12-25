import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, DateField, Field, IconButton, Row, Screen, Select, Small, Toggle } from '@/components/ui';
import { useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { DEFAULT_EVENT_KINDS, type YardEvent } from '@/data/types';
import { addDays, eventTime, formatDate, today, uid } from '@/data/util';
import { only } from '@/components/guards';
import { colors, fonts, space } from '@/theme';

const NO_ARENA = 'No arena';

/** The yard's event types: add one, rename one (its events follow), or remove one. */
function EventTypes({ kinds, onClose }: { kinds: string[]; onClose: () => void }) {
  const { mutate } = useStore();
  const [names, setNames] = useState(kinds);
  const [added, setAdded] = useState('');
  const save = () => {
    mutate((d) => {
      const next: string[] = [];
      names.forEach((n, i) => {
        const name = n.trim();
        if (!name || next.includes(name)) return;
        next.push(name);
        // Renamed: events of the old type take the new name.
        if (kinds[i] && kinds[i] !== name) for (const e of d.events) if (e.kind === kinds[i]) e.kind = name;
      });
      const extra = added.trim();
      if (extra && !next.includes(extra)) next.push(extra);
      d.yard.eventKinds = next.length ? next : [...DEFAULT_EVENT_KINDS];
    });
    onClose();
  };
  return (
    <Card style={{ marginBottom: space.md }}>
      <Small style={{ marginBottom: space.md }}>
        Rename a type and its events change with it. Removing one keeps its events as they are.
      </Small>
      {names.map((n, i) => (
        <Row key={i} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field
              label={`Type ${i + 1}`}
              accessibilityLabel={`Event type ${kinds[i] ?? n}`}
              value={n}
              onChangeText={(v) => setNames((ns) => ns.map((x, j) => (j === i ? v : x)))}
            />
          </View>
          <View style={{ marginTop: 26 }}>
            <IconButton
              name="trash-2"
              color={colors.rose}
              label={`Remove ${kinds[i] ?? n}`}
              onPress={() => setNames((ns) => ns.map((x, j) => (j === i ? '' : x)))}
            />
          </View>
        </Row>
      ))}
      <Field label="Add a new type" value={added} onChangeText={setAdded} placeholder="e.g. Fun ride, Hack, Talk" />
      <Row>
        <Button small icon="check" label="Save types" onPress={save} />
        <Button small variant="ghost" label="Cancel" onPress={onClose} />
      </Row>
    </Card>
  );
}

function EditEvent() {
  const { id, date } = useLocalSearchParams<{ id?: string; date?: string }>();
  const { db, mutate, me } = useStore();
  const existing = db.events.find((e) => e.id === id);
  const kinds = db.yard.eventKinds ?? DEFAULT_EVENT_KINDS;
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
  const timeOk = (t?: string) => !t || /^([01]?\d|2[0-3]):[0-5]\d$/.test(t);
  const endOk = !e.endTime || !e.time || e.endTime.padStart(5, '0') > e.time.padStart(5, '0');
  const canSave = !!e.title.trim() && timeOk(e.time) && timeOk(e.endTime) && endOk;

  const save = () => {
    if (!canSave) return;
    const now = new Date().toISOString();
    const clean: YardEvent = {
      ...e,
      title: e.title.trim(),
      time: e.time?.trim() || undefined,
      endTime: e.endTime?.trim() || undefined,
    };
    mutate((d) => {
      const i = d.events.findIndex((x) => x.id === clean.id);
      if (i >= 0) d.events[i] = clean;
      else d.events.push(clean);
      if (announce && me) {
        const when = eventTime(clean);
        d.updates.push({
          id: uid('up'),
          title: clean.title,
          body: `${clean.kind} on ${formatDate(clean.date, { year: true })}${when ? `, ${when}` : ''}${clean.arena ? ` in the ${clean.arena.toLowerCase()}` : ''}. ${clean.description ?? ''}`.trim(),
          date: today(),
          pinned: false,
        });
        for (const t of d.threads) {
          t.messages.push({
            id: uid('m'),
            fromId: me.id,
            body: `New in the yard diary: ${clean.title} — ${formatDate(clean.date)}${when ? `, ${when}` : ''}`,
            at: now,
            broadcast: true,
          });
          t.lastReadByYard = now;
        }
      }
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit event' : 'New event' }} />
      <Screen>
        <Field label="Title" value={e.title} onChangeText={(v) => set('title', v)} placeholder="e.g. Christmas show jumping" />
        <Select
          label="Type"
          value={e.kind}
          options={kinds.includes(e.kind) ? kinds : [e.kind, ...kinds]}
          onChange={(v) => set('kind', v)}
        />
        {editingTypes ? (
          <EventTypes kinds={kinds} onClose={() => setEditingTypes(false)} />
        ) : (
          <Pressable
            onPress={() => setEditingTypes(true)}
            accessibilityRole="button"
            hitSlop={8}
            style={{ marginTop: -6, marginBottom: space.md }}
          >
            <Small style={{ color: colors.saddle, fontFamily: fonts.sansMedium }}>Add or edit event types</Small>
          </Pressable>
        )}
        <DateField label="Date" value={e.date} onChange={(v) => set('date', v)} />
        <Row>
          <View style={{ flex: 1 }}>
            <Field label="Start time" value={e.time ?? ''} onChangeText={(v) => set('time', v)} placeholder="e.g. 10:00" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="End time" value={e.endTime ?? ''} onChangeText={(v) => set('endTime', v)} placeholder="e.g. 13:00" />
          </View>
        </Row>
        {(!timeOk(e.time) || !timeOk(e.endTime)) && (
          <Small style={{ color: colors.rose, marginTop: -6, marginBottom: space.md }}>Times look like 09:30 or 14:00.</Small>
        )}
        {timeOk(e.time) && timeOk(e.endTime) && !endOk && (
          <Small style={{ color: colors.rose, marginTop: -6, marginBottom: space.md }}>
            The end time needs to be after the start.
          </Small>
        )}
        {db.yard.arenas.length > 0 && (
          <Select
            label="Arena"
            value={e.arena ?? NO_ARENA}
            options={[NO_ARENA, ...db.yard.arenas]}
            onChange={(v) => set('arena', v === NO_ARENA ? undefined : v)}
          />
        )}
        <Field label="Where" value={e.location ?? ''} onChangeText={(v) => set('location', v)} />
        <Field
          label="Details"
          multiline
          value={e.description ?? ''}
          onChangeText={(v) => set('description', v)}
          placeholder="Classes, prices, what to bring…"
        />
        {!existing && (
          <Toggle
            label="Tell all liveries"
            value={announce}
            onChange={setAnnounce}
            hint="Posts to the noticeboard and messages everyone."
          />
        )}
        <Button label={existing ? 'Save changes' : 'Add to diary'} onPress={save} disabled={!canSave} />
      </Screen>
    </>
  );
}

export default only(['yard'], EditEvent, 'events');
