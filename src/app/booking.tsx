import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DayStrip } from '@/components/shared';
import { Card, Chips, Field, Icon, Screen, Small, confirm } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { addDays, formatDate, hourLabel, homeFor, today, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';
import { only } from '@/components/guards';

const KINDS = ['Hired out', 'Maintenance', 'Yard use'];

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
  const [kind, setKind] = useState(KINDS[0]);
  const [details, setDetails] = useState('');

  if (me.role !== 'yard') return <Redirect href={homeFor(me.role)} />;

  const isLessonArena = arena === db.yard.lessonArena;
  const hours = Array.from({ length: db.yard.arenaCloseHour - db.yard.arenaOpenHour }, (_, i) => db.yard.arenaOpenHour + i);
  const nowHour = new Date().getHours();
  const label = `${kind}${details.trim() ? ` · ${details.trim()}` : ''}`;
  const marked = Object.fromEntries(
    Array.from({ length: 21 }, (_, i) => addDays(today(), i)).map((d) => [
      d,
      db.bookings.filter((b) => b.date === d && b.arena === arena).length,
    ]),
  );

  const block = (hour: number) =>
    mutate((d) => {
      d.bookings.push({ id: uid('b'), arena, date, hour, ownerId: me.id, note: label });
    });

  const unblock = (id: string, hour: number) =>
    confirm(
      `Free up the ${arena.toLowerCase()} at ${hourLabel(hour)}?`,
      () =>
        mutate((d) => {
          d.bookings = d.bookings.filter((b) => b.id !== id);
        }),
      'Free up',
    );

  return (
    <>
      <Stack.Screen options={{ title: 'Arenas' }} />
      <Screen>
        <Chips options={arenas} value={arena} onChange={setArena} />
        {isLessonArena && (
          <Card tone="moss" style={{ marginBottom: space.md }}>
            <Small>Lessons are held here. Lesson times show below; change them in the lesson diary.</Small>
          </Card>
        )}

        <DayStrip value={date} onChange={setDate} marked={marked} markLabel="blocked" />

        <Chips label="Block time as" options={KINDS} value={kind} onChange={setKind} />
        <Field
          label="Details (optional)"
          value={details}
          onChangeText={setDetails}
          placeholder={kind === 'Hired out' ? 'e.g. Pony Club rally, hired to J. Smith' : 'e.g. Harrowing'}
        />

        <Small style={{ marginBottom: space.sm }}>
          {formatDate(date, { year: true })} · tap a free hour to block it, tap a blocked hour to free it up
        </Small>

        <View style={{ gap: 6 }}>
          {hours.map((h) => {
            const b = db.bookings.find((x) => x.date === date && x.hour === h && x.arena === arena);
            const lessons = isLessonArena
              ? db.lessons
                  .filter((l) => l.date === date && Number(l.time.slice(0, 2)) === h)
                  .sort((a, c) => (a.time < c.time ? -1 : 1))
              : [];
            const past = date === today() && h < nowHour;
            // A yard event booked in this arena covers its hours.
            const ev = db.events.find((x) => {
              if (x.date !== date || x.arena !== arena || !x.time) return false;
              const start = Number(x.time.split(':')[0]);
              const end = x.endTime ? Number(x.endTime.split(':')[0]) + (x.endTime.endsWith(':00') ? 0 : 1) : start + 1;
              return h >= start && h < Math.max(end, start + 1);
            });
            const lessonText = lessons
              .map((l) => {
                const who = l.booking ? db.users.find((u) => u.id === l.booking!.ownerId)?.name.split(' ')[0] : undefined;
                return `${l.time} ${who ?? 'open'}`;
              })
              .join(' · ');
            const text = b
              ? (b.note ?? 'Blocked')
              : ev
                ? `Event · ${ev.title}`
                : lessons.length
                  ? `Lessons · ${lessonText}`
                  : past
                    ? '—'
                    : 'Free';
            const hired = !!b?.note?.startsWith('Hired out');
            const bg = b
              ? hired
                ? colors.saddle
                : colors.saddleSoft
              : ev
                ? colors.oat
                : lessons.length
                  ? colors.moss
                  : colors.paper;
            const fg = hired ? colors.cream : colors.ink;
            const onPress = () => {
              if (b) return unblock(b.id, h);
              if (ev) return router.push(`/event/${ev.id}`);
              if (lessons.length) return router.push({ pathname: '/lessons', params: { date } });
              if (!past) block(h);
            };
            return (
              <Pressable
                key={h}
                onPress={onPress}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.md,
                  padding: space.md,
                  borderRadius: radius.sm,
                  backgroundColor: bg,
                  borderWidth: 0.5,
                  borderColor: colors.stone,
                  opacity: past && !b && !lessons.length ? 0.45 : pressed ? 0.8 : 1,
                })}
              >
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: fg, width: 96 }}>
                  {hourLabel(h)}–{hourLabel(h + 1)}
                </Text>
                <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14, color: b || lessons.length ? fg : colors.muted }}>
                  {text}
                </Text>
                {b && <Icon name="x" size={16} color={fg} />}
                {!b && lessons.length > 0 && <Icon name="chevron-right" size={16} color={colors.forest} />}
                {!b && !lessons.length && !past && <Icon name="plus" size={16} color={colors.forest} />}
              </Pressable>
            );
          })}
        </View>
        <Small style={{ marginTop: space.lg }}>
          Open {hourLabel(db.yard.arenaOpenHour)}–{hourLabel(db.yard.arenaCloseHour)}. Horse owners can't book arenas. They see
          blocked times in their diary.
        </Small>
      </Screen>
    </>
  );
}

export default only(['yard'], Booking, 'arenas');
