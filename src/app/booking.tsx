import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { type Press, eased, pressedStyle } from '@/components/press';
import { Sheet } from '@/components/Sheet';
import { DayStrip } from '@/components/shared';
import { toast } from '@/components/Toast';
import { Button, Chips, Field, FilterChips, Icon, type IconName, Notice, Screen, Small, Strong } from '@/components/ui';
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
        icon: what === 'Hired out' ? 'key' : what === 'Maintenance' ? 'tool' : 'lock',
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
        icon: 'user-check',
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
        <View style={{ gap: 8 }}>
          {slots.map((s) => (
            <SlotRow key={s.from} slot={s} onPress={s.onPress ?? (s.kind === 'blocked' ? () => setOpen(s) : undefined)} />
          ))}
        </View>
        <View style={{ height: space.lg }} />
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

function SlotRow({ slot: s, onPress }: { slot: Slot; onPress?: () => void }) {
  const hired = s.kind === 'blocked' && s.title === 'Hired out';
  const quiet = s.kind === 'free' || s.kind === 'past';
  const bg = hired
    ? colors.saddle
    : s.kind === 'blocked'
      ? colors.saddleSoft
      : s.kind === 'event'
        ? colors.oat
        : s.kind === 'lessons'
          ? colors.moss
          : s.kind === 'past'
            ? 'transparent'
            : colors.paper;
  const fg = hired ? colors.cream : colors.ink;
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
          alignItems: 'center',
          gap: space.md,
          paddingHorizontal: 14,
          minHeight: quiet ? 48 : 48 + Math.min(3, hours - 1) * 18,
          paddingVertical: 8,
          borderRadius: radius.sm,
          backgroundColor: bg,
          borderWidth: 1,
          borderStyle: s.kind === 'past' ? 'dashed' : 'solid',
          borderColor: quiet ? colors.stone : bg,
          opacity: s.kind === 'past' ? 0.6 : 1,
        },
        eased,
        hovered && !!onPress && { borderColor: colors.taupe },
        pressed && pressedStyle,
      ]}
    >
      <Text style={[{ fontFamily: fonts.sansBold, fontSize: 13.5, color: fg, width: 104 }, tabular]}>
        {hourLabel(s.from)}–{hourLabel(s.to)}
      </Text>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: quiet ? fonts.sans : fonts.sansMedium,
            fontSize: 14.5,
            lineHeight: 20,
            color: quiet ? colors.muted : fg,
          }}
        >
          {s.title}
        </Text>
        {!!s.note && <Small style={{ color: hired ? colors.cream : colors.muted }}>{s.note}</Small>}
      </View>
      {s.kind === 'free' ? (
        <Icon name="plus" size={17} color={colors.forest} />
      ) : (
        s.icon && <Icon name={s.icon} size={17} color={hired ? colors.cream : colors.saddle} />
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
