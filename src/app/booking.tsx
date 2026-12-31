import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { type Press, eased, pressedStyle } from '@/components/press';
import { Sheet } from '@/components/Sheet';
import { DayStrip } from '@/components/shared';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Chips,
  Field,
  FilterChips,
  Icon,
  type IconName,
  Notice,
  Row,
  Screen,
  Small,
  Strong,
  styles,
} from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import type { Booking as ArenaBooking } from '@/data/types';
import { addDays, formatDate, homeFor, hourLabel, today, uid } from '@/data/util';
import { colors, fonts, radius, space, tabular } from '@/theme';

const KINDS = ['Hired out', 'Maintenance', 'Yard use'] as const;
type Kind = (typeof KINDS)[number];

/** A stretch of the day in one arena: free, or what it's taken by. */
type Slot = {
  from: number;
  to: number;
  kind: 'free' | 'blocked' | 'event' | 'lessons' | 'past';
  title: string;
  note?: string;
  icon?: IconName;
  bookings?: ArenaBooking[];
  onPress?: () => void;
};

/**
 * Arena diary for the yard owner. Only the yard blocks arena time (hiring an arena out, maintenance or yard use).
 * Lessons always take place in the lesson arena, so those hours show the lessons instead.
 */
function Booking() {
  const params = useLocalSearchParams<{ date?: string; arena?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const arenas = db.yard.arenas;
  const [date, setDate] = useState(params.date ?? today());
  const [arena, setArena] = useState(params.arena && arenas.includes(params.arena) ? params.arena : arenas[0]);
  const [adding, setAdding] = useState<number | undefined>();
  const [open, setOpen] = useState<Slot | undefined>();

  if (me.role !== 'yard') return <Redirect href={homeFor(me.role)} />;

  const isLessonArena = arena === db.yard.lessonArena;
  const { arenaOpenHour: first, arenaCloseHour: close } = db.yard;
  const nowHour = new Date().getHours();
  const marked = Object.fromEntries(
    Array.from({ length: 60 }, (_, i) => addDays(today(), i)).map((d) => [
      d,
      db.bookings.filter((b) => b.date === d && b.arena === arena).length,
    ]),
  );

  const at = (h: number): Slot => {
    const b = db.bookings.find((x) => x.date === date && x.hour === h && x.arena === arena);
    if (b) {
      const [what, ...rest] = (b.note ?? 'Blocked').split(' · ');
      return {
        from: h,
        to: h + 1,
        kind: 'blocked',
        title: what,
        note: rest.join(' · ') || undefined,
        icon: what === 'Hired out' ? 'key' : what === 'Maintenance' ? 'wrench' : 'lock',
        bookings: [b],
      };
    }
    // A yard event booked in this arena covers its hours.
    const ev = db.events.find((x) => {
      if (x.date !== date || x.arena !== arena || !x.time) return false;
      const start = Number(x.time.split(':')[0]);
      const end = x.endTime ? Number(x.endTime.split(':')[0]) + (x.endTime.endsWith(':00') ? 0 : 1) : start + 1;
      return h >= start && h < Math.max(end, start + 1);
    });
    if (ev)
      return {
        from: h,
        to: h + 1,
        kind: 'event',
        title: ev.title,
        note: ev.kind,
        icon: 'award',
        onPress: () => router.push(`/event/${ev.id}`),
      };
    const lessons = isLessonArena
      ? db.lessons.filter((l) => l.date === date && Number(l.time.slice(0, 2)) === h).sort((a, c) => (a.time < c.time ? -1 : 1))
      : [];
    if (lessons.length)
      return {
        from: h,
        to: h + 1,
        kind: 'lessons',
        title: lessons.length === 1 ? 'Lesson' : `${lessons.length} lessons`,
        note: lessons
          .map((l) => {
            const who = l.booking && db.users.find((u) => u.id === l.booking!.ownerId)?.name.split(' ')[0];
            return `${l.time} ${who ?? 'not booked yet'}`;
          })
          .join(', '),
        icon: 'lesson',
        onPress: () => router.push({ pathname: '/lessons', params: { date } }),
      };
    if (date < today() || (date === today() && h < nowHour)) return { from: h, to: h + 1, kind: 'past', title: 'Gone' };
    return { from: h, to: h + 1, kind: 'free', title: 'Free', onPress: () => setAdding(h) };
  };

  // Hours in a row taken by the same thing are one stretch, and so are hours that have gone.
  const slots: Slot[] = [];
  for (let h = first; h < close; h++) {
    const s = at(h);
    const prev = slots[slots.length - 1];
    if (
      prev &&
      prev.kind === s.kind &&
      s.kind !== 'free' &&
      s.kind !== 'lessons' &&
      prev.title === s.title &&
      prev.note === s.note
    ) {
      prev.to = s.to;
      if (s.bookings) prev.bookings = [...(prev.bookings ?? []), ...s.bookings];
    } else slots.push(s);
  }
  // How long it's free for from an hour, for blocking several at once.
  const freeFrom = (h: number) => {
    let n = 0;
    while (h + n < close && at(h + n).kind === 'free') n++;
    return n;
  };

  const block = (hour: number, length: number, note: string) => {
    mutate((d) => {
      for (let h = hour; h < hour + length; h++)
        if (!d.bookings.some((b) => b.date === date && b.hour === h && b.arena === arena))
          d.bookings.push({ id: uid('b'), arena, date, hour: h, ownerId: me.id, note });
    });
    setAdding(undefined);
    toast(`${arena} blocked, ${hourLabel(hour)} to ${hourLabel(hour + length)}`);
  };
  const free = (s: Slot) => {
    const was = s.bookings ?? [];
    mutate((d) => {
      d.bookings = d.bookings.filter((b) => !was.some((x) => x.id === b.id));
    });
    setOpen(undefined);
    toast(`${arena} free again, ${hourLabel(s.from)} to ${hourLabel(s.to)}`, {
      undo: () => mutate((d) => void d.bookings.push(...was)),
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Arena diary' }} />
      <Screen>
        {arenas.length > 1 && (
          <FilterChips
            label="Which arena?"
            options={arenas.map((a) => ({ key: a, label: a }))}
            value={arena}
            onChange={(a) => setArena(a)}
          />
        )}
        <DayStrip value={date} onChange={setDate} marked={marked} markLabel="blocked" />

        <Small style={{ marginTop: space.sm, marginBottom: space.md }}>
          {formatDate(date, { year: true })}. Tap a free hour to hire it out or block it off.
        </Small>
        <Card list style={{ marginBottom: space.xl }}>
          {slots.map((s, i) => (
            <SlotRow
              key={s.from}
              slot={s}
              last={i === slots.length - 1}
              onPress={s.onPress ?? (s.kind === 'blocked' ? () => setOpen(s) : undefined)}
            />
          ))}
        </Card>
        <Notice
          icon="info"
          title="Only you can book the arenas"
          text={`Horse owners see what’s blocked in their diary.${isLessonArena ? ' Lessons are held in this one, so they show here too.' : ''}`}
        />
      </Screen>
      {adding !== undefined && (
        <BlockSheet
          arena={arena}
          date={date}
          hour={adding}
          most={freeFrom(adding)}
          onClose={() => setAdding(undefined)}
          onBlock={block}
        />
      )}
      {open && (
        <Sheet
          onClose={() => setOpen(undefined)}
          title={open.title}
          note={`${arena}, ${formatDate(date)}, ${hourLabel(open.from)} to ${hourLabel(open.to)}`}
          footer={<Button variant="danger" icon="unlock" label="Free it up again" onPress={() => free(open)} />}
        >
          {!!open.note && <Strong>{open.note}</Strong>}
        </Sheet>
      )}
    </>
  );
}

/** One line of the timetable: the time, and what's on. Free hours are quiet; anything taken has a panel of its own. */
function SlotRow({ slot: s, last, onPress }: { slot: Slot; last: boolean; onPress?: () => void }) {
  const quiet = s.kind === 'free' || s.kind === 'past';
  const hired = s.kind === 'blocked' && s.title === 'Hired out';
  const edge = hired
    ? colors.saddle
    : s.kind === 'blocked'
      ? colors.taupe
      : s.kind === 'event'
        ? colors.brass
        : colors.forestSoft;
  const hours = s.to - s.from;
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${hourLabel(s.from)} to ${hourLabel(s.to)}: ${[s.title, s.note].filter(Boolean).join(', ')}${s.kind === 'free' ? '. Block this hour' : ''}`}
      style={({ pressed, hovered }: Press) => [
        {
          flexDirection: 'row',
          gap: space.md,
          alignItems: quiet ? 'center' : 'stretch',
          minHeight: quiet ? 50 : 62 + Math.min(3, hours - 1) * 20,
          paddingVertical: quiet ? 0 : 6,
          borderBottomWidth: last ? 0 : 1,
          borderBottomColor: colors.line,
        },
        eased,
        hovered && !!onPress && { backgroundColor: 'rgba(122, 74, 52, 0.05)' },
        pressed && pressedStyle,
      ]}
    >
      <View style={{ width: 62, justifyContent: 'center' }}>
        <Text
          style={[
            { fontFamily: fonts.serif, fontSize: 18, lineHeight: 24, color: s.kind === 'past' ? colors.muted : colors.ink },
            tabular,
          ]}
        >
          {hourLabel(s.from)}
        </Text>
        {hours > 1 && <Small style={[{ fontSize: 12.5, lineHeight: 16 }, tabular]}>to {hourLabel(s.to)}</Small>}
      </View>
      {quiet ? (
        <>
          <Small style={{ flex: 1 }}>{s.title}</Small>
          {s.kind === 'free' && <Icon name="plus" size={20} color={colors.saddle} />}
        </>
      ) : (
        <Row
          gap={space.md}
          style={{
            flex: 1,
            paddingHorizontal: 14,
            paddingVertical: 8,
            backgroundColor: colors.paper,
            borderRadius: radius.sm,
            borderLeftWidth: 3,
            borderLeftColor: edge,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.listTitle}>{s.title}</Text>
            {!!s.note && <Small>{s.note}</Small>}
          </View>
          {s.icon && <Icon name={s.icon} size={20} color={edge === colors.taupe ? colors.saddle : edge} />}
        </Row>
      )}
    </Pressable>
  );
}

/** What an hour (or a few) is being taken for. */
function BlockSheet({
  arena,
  date,
  hour,
  most,
  onClose,
  onBlock,
}: {
  arena: string;
  date: string;
  hour: number;
  /** How many hours it's free for. */
  most: number;
  onClose: () => void;
  onBlock: (hour: number, length: number, note: string) => void;
}) {
  const [kind, setKind] = useState<Kind>('Hired out');
  const [details, setDetails] = useState('');
  const [length, setLength] = useState(1);
  const lengths = [1, 2, 3, 4, 6, 8].filter((n) => n < most);
  if (most > 0) lengths.push(most);
  const words = (n: number) => (n === most && n > 1 ? `Until ${hourLabel(hour + n)}` : `${n} hour${n === 1 ? '' : 's'}`);
  return (
    <Sheet
      onClose={onClose}
      title={`Block the ${/arena|school|ménage|manege|pen|walker/i.test(arena) ? arena.toLowerCase() : arena}`}
      note={`${formatDate(date)}, from ${hourLabel(hour)}`}
      footer={
        <Button
          label={`Block ${hourLabel(hour)} to ${hourLabel(hour + length)}`}
          onPress={() => onBlock(hour, length, [kind, details.trim()].filter(Boolean).join(' · '))}
        />
      }
    >
      <Chips label="What for?" options={KINDS} value={kind} onChange={setKind} />
      {lengths.length > 1 && (
        <Chips
          label="How long?"
          options={lengths.map(words)}
          value={words(length)}
          onChange={(w) => setLength(lengths.find((n) => words(n) === w) ?? 1)}
        />
      )}
      <Field
        label="Details"
        optional
        value={details}
        onChangeText={setDetails}
        placeholder={kind === 'Hired out' ? 'e.g. Pony Club rally' : kind === 'Maintenance' ? 'e.g. Harrowing' : 'e.g. Schooling'}
      />
    </Sheet>
  );
}

export default only(['yard'], Booking, 'arenas');
