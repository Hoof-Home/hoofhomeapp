import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, type ViewStyle } from 'react-native';

import { on } from '@/data/features';
import { requestStatusForOwner } from '@/data/requests';
import type { DB, Horse } from '@/data/types';
import {
  addDays,
  careLabel,
  eventTime,
  formatDate,
  horseBarn,
  horseWhere,
  hourLabel,
  ledger,
  lessonLabel,
  money,
  MONTHS_LONG,
  parseDate,
  relativeDay,
  today,
  withQty,
} from '@/data/util';
import { colors, fonts, lining, radius, space, tabular } from '@/theme';

import { MenuButton, type MenuItem } from './MoreMenu';
import { type Press, eased, pressedStyle } from './press';
import { Sheet } from './Sheet';
import {
  Body,
  Card,
  DayCell,
  Empty,
  Figure,
  Heading,
  HorseAvatar,
  Icon,
  IconBadge,
  IconButton,
  IconName,
  LinkText,
  ListItem,
  MonthCalendar,
  Pill,
  Row,
  Section,
  Small,
  Strong,
  LongList,
  Title,
  dateInWords,
  styles,
} from './ui';
import { useRoomy, useWide } from './useWide';

/* ---------- Words ---------- */

/** "Good morning", "Good afternoon" or "Good evening", by the clock. */
export function hello(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

const FIGURES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** A small number as it's said: "three", but "14". */
export const inWords = (n: number) => FIGURES[n] ?? String(n);

/** "Bramble", "Bramble and Pip", "Bramble, Pip and Duchess". */
export const together = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export const capital = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);

/* ---------- Horses ---------- */

/** A horse's next booked visit, from today on. */
export function nextVisit(db: DB, horseId: string) {
  return db.visits
    .filter((v) => v.horseId === horseId && !v.done && v.date >= today())
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
}

/** Horses as a row of portraits, for the handful someone owns: each looking out of its stable door, with its name beneath. */
export function HorsePortraits({ horses, db }: { horses: Horse[]; db: DB }) {
  const roomy = useRoomy();
  // One has the page to itself. More sit side by side.
  const height = horses.length === 1 ? 236 : roomy ? 214 : 176;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: horses.length === 1 && !roomy ? 'center' : 'flex-start',
        marginHorizontal: -6,
        rowGap: space.xl,
      }}
    >
      {horses.map((h) => (
        <HorsePortrait
          key={h.id}
          horse={h}
          db={db}
          height={height}
          style={{ width: horses.length === 1 ? 300 : roomy ? 220 : '50%' }}
        />
      ))}
    </View>
  );
}

function HorsePortrait({ horse, db, height, style }: { horse: Horse; db: DB; height: number; style: ViewStyle }) {
  const stable = db.stables.find((s) => s.id === horse.stableId);
  const visit = nextVisit(db, horse.id);
  const where = stable?.name ?? horseBarn(db, horse);
  const next = visit && `${visit.kind} ${near(visit.date)}`;
  return (
    <Pressable
      onPress={() => router.push(`/horse/${horse.id}`)}
      accessibilityRole="link"
      accessibilityLabel={[horse.name, horse.underVetCare && 'under vet care', where, `${horse.livery} livery`, next]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }: Press) => [{ alignItems: 'center', paddingHorizontal: 6 }, eased, style, pressed && pressedStyle]}
    >
      <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={height} framed />
      <Text style={[styles.heading, { fontSize: 24, lineHeight: 31, marginTop: 12, textAlign: 'center' }]}>{horse.name}</Text>
      <Small style={{ textAlign: 'center' }}>{[where, `${horse.livery} livery`].filter(Boolean).join(' · ')}</Small>
      {horse.underVetCare ? (
        <Pill tone="rose" icon="vet" label="Under vet care" centred />
      ) : (
        !!next && <Pill tone="saddle" label={next} centred />
      )}
    </Pressable>
  );
}

/** A day in the middle of a sentence: "today", "tomorrow", "on Fri 8 Jan". */
export const near = (date: string) => {
  const day = relativeDay(date);
  return day === formatDate(date) ? `on ${day}` : day.toLowerCase();
};

/** One horse on one line, for the long lists a full yard has. */
export function HorseRow({
  horse,
  db,
  last,
  vetCare,
}: {
  horse: Horse;
  db: DB;
  last?: boolean;
  /** In a list that's all vet care: the vet's note in place of the badge. */
  vetCare?: boolean;
}) {
  const stable = db.stables.find((s) => s.id === horse.stableId);
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const visit = nextVisit(db, horse.id);
  return (
    <ListItem
      last={last}
      onPress={() => router.push(`/horse/${horse.id}`)}
      title={horse.name}
      subtitle={[stable?.name ?? horseBarn(db, horse), owner?.name, `${horse.livery} livery`].filter(Boolean).join(' · ')}
      left={<HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={52} />}
      note={
        vetCare
          ? horse.vetCareNote
          : visit && visit.date <= addDays(today(), 7)
            ? `${visit.kind} · ${relativeDay(visit.date)}`
            : undefined
      }
      right={
        horse.underVetCare && !vetCare ? (
          <Row gap={6}>
            <Pill tone="rose" label="Vet care" />
            <Icon name="chevron-right" size={15} color={colors.faint} />
          </Row>
        ) : undefined
      }
    />
  );
}

/** A horse to pick, with its picture: one of a few or, with `many`, as many as you like. */
export function HorseChip({
  horse,
  label = horse.name,
  on,
  many,
  onPress,
}: {
  horse: Horse;
  label?: string;
  on: boolean;
  many?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={many ? 'checkbox' : 'radio'}
      aria-checked={on}
      accessibilityLabel={label}
      style={({ pressed, hovered }: Press) => [
        styles.chip,
        eased,
        { minHeight: 52, paddingLeft: 8, paddingRight: 16, paddingVertical: 5, gap: 10 },
        hovered && !on && { borderColor: colors.brass },
        on && { backgroundColor: colors.moss, borderColor: colors.forest, boxShadow: `inset 0 0 0 1px ${colors.forest}` },
        pressed && { opacity: 0.8 },
      ]}
    >
      <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={40} />
      <Text style={{ fontFamily: on ? fonts.sansBold : fonts.sansMedium, fontSize: 14.5, color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}

/** Which of someone's horses this is for. Nothing to choose with only one. */
export function HorsePicker({
  horses,
  value,
  onChange,
  label = 'Which horse?',
}: {
  horses: Horse[];
  value: string | undefined;
  onChange: (id: string) => void;
  label?: string;
}) {
  if (horses.length < 2) return null;
  return (
    <View style={{ marginBottom: space.lg }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.chipWrap}>
        {horses.map((h) => (
          <HorseChip key={h.id} horse={h} on={h.id === value} onPress={() => onChange(h.id)} />
        ))}
      </View>
    </View>
  );
}

/* ---------- Noticeboard ---------- */

export function Noticeboard({ db, limit }: { db: DB; limit?: number }) {
  const items = [...db.updates].sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.date < b.date ? 1 : -1));
  const shown = limit ? items.slice(0, limit) : items;
  if (!shown.length) return <Empty icon="clipboard" text="No yard updates yet." />;
  return (
    <>
      {shown.map((u) => (
        <Card key={u.id} tone={u.pinned ? 'saddle' : 'paper'} style={{ marginBottom: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Strong style={{ flex: 1 }}>{u.title}</Strong>
            {u.pinned && <Icon name="pin" size={15} color={colors.saddle} />}
          </Row>
          <Small style={{ marginBottom: 6 }}>{relativeDay(u.date)}</Small>
          <Body>{u.body}</Body>
        </Card>
      ))}
    </>
  );
}

/* ---------- Agenda: everything happening on a day ---------- */

export type AgendaItem = {
  id: string;
  date: string;
  sortKey: string;
  icon: IconName;
  title: string;
  subtitle: string;
  /** "10:00" or "10:00–13:00": shown on its own so a day reads like a timetable. */
  time?: string;
  /** Where a request has got to. */
  status?: { label: string; tone: 'moss' | 'saddle' | 'rose' };
  tone: 'moss' | 'saddle' | 'rose' | 'oat' | 'forest';
  onPress?: () => void;
  /** Owner requests show in their own 'Requests' list under each day. */
  group?: 'requests';
};

export function agendaFor(db: DB, opts: { horseIds?: string[]; ownerId?: string; yardView?: 'yard' | 'staff' }): AgendaItem[] {
  const canManage = !opts.ownerId && opts.yardView !== 'staff';
  const horseOk = (id?: string) => !opts.horseIds || (!!id && opts.horseIds.includes(id));
  const horseName = (id?: string) => db.horses.find((h) => h.id === id)?.name;
  const items: AgendaItem[] = [];

  for (const e of on(db, 'events') ? db.events : []) {
    items.push({
      id: `e-${e.id}`,
      date: e.date,
      sortKey: e.time ?? '00:00',
      icon:
        e.kind === 'Competition'
          ? 'award'
          : e.kind === 'Clinic'
            ? 'book-open'
            : e.kind === 'Social'
              ? 'champagne'
              : e.kind === 'Yard'
                ? 'flag'
                : 'calendar',
      title: e.title,
      time: eventTime(e) || undefined,
      subtitle: [e.kind, e.arena, e.location !== e.arena ? e.location : undefined].filter(Boolean).join(' · '),
      tone: 'saddle',
      onPress: () => router.push(`/event/${e.id}`),
    });
  }
  // Visits the yard has booked for everyone: horses added to them show under the one entry.
  const yardVisits = db.yardVisits ?? [];
  for (const yv of yardVisits) {
    const linked = db.visits.filter((v) => v.yardVisitId === yv.id);
    const mine = linked.filter((v) => horseOk(v.horseId)).map((v) => horseName(v.horseId));
    const who = opts.ownerId
      ? mine.length
        ? `${mine.join(', ')} added`
        : yv.date >= today()
          ? 'Tap to add your horse'
          : undefined
      : `${linked.length} horse${linked.length === 1 ? '' : 's'}`;
    items.push({
      id: `yv-${yv.id}`,
      date: yv.date,
      sortKey: yv.time ?? '00:00',
      icon: yv.kind === 'Vet' ? 'vet' : yv.kind === 'Farrier' ? 'farrier' : 'activity',
      title: `${yv.kind} at the yard`,
      time: yv.time || undefined,
      subtitle: [yv.practitioner !== yv.kind ? yv.practitioner : undefined, who].filter(Boolean).join(' · '),
      tone: yv.kind === 'Vet' ? 'rose' : 'moss',
      onPress: () => router.push({ pathname: '/yard-visit', params: { id: yv.id } }),
    });
  }
  for (const v of db.visits) {
    if (!horseOk(v.horseId)) continue;
    if (v.yardVisitId && yardVisits.some((yv) => yv.id === v.yardVisitId)) continue;
    items.push({
      id: `v-${v.id}`,
      date: v.date,
      sortKey: v.time ?? '00:00',
      icon: v.kind === 'Vet' ? 'vet' : v.kind === 'Farrier' ? 'farrier' : 'activity',
      title: `${v.kind} · ${horseName(v.horseId) ?? ''}`,
      time: v.time || undefined,
      subtitle: [v.practitioner, v.done ? 'Done' : undefined, v.paymentProof ? 'Paid ✓' : undefined].filter(Boolean).join(' · '),
      tone: v.kind === 'Vet' ? 'rose' : 'moss',
      onPress: () => router.push({ pathname: '/visit', params: { id: v.id } }),
    });
  }
  // Arena time the yard has blocked out. Back-to-back hours with the same reason show as one entry.
  // Horse owners see these too, so they know when an arena is unavailable.
  const blocks = [...(on(db, 'arenas') ? db.bookings : [])].sort((a, b) =>
    a.arena + a.date + String(a.hour).padStart(2, '0') < b.arena + b.date + String(b.hour).padStart(2, '0') ? -1 : 1,
  );
  for (let i = 0; i < blocks.length;) {
    const first = blocks[i];
    let end = first.hour + 1;
    let j = i + 1;
    while (
      j < blocks.length &&
      blocks[j].arena === first.arena &&
      blocks[j].date === first.date &&
      blocks[j].hour === end &&
      blocks[j].note === first.note
    ) {
      end++;
      j++;
    }
    items.push({
      id: `b-${first.id}`,
      date: first.date,
      sortKey: hourLabel(first.hour),
      icon: 'clock',
      title: first.arena,
      time: `${hourLabel(first.hour)}–${hourLabel(end)}`,
      subtitle: opts.ownerId ? `Unavailable · ${first.note ?? 'Yard use'}` : (first.note ?? 'Blocked'),
      tone: 'oat',
      onPress: canManage
        ? () => router.push({ pathname: '/booking', params: { date: first.date, arena: first.arena } })
        : undefined,
    });
    i = j;
  }
  for (const l of on(db, 'lessons') ? db.lessons : []) {
    if (!l.booking) continue;
    if (opts.ownerId && l.booking.ownerId !== opts.ownerId) continue;
    const who = db.users.find((u) => u.id === l.booking!.ownerId)?.name.split(' ')[0];
    items.push({
      id: `l-${l.id}`,
      date: l.date,
      sortKey: l.time,
      icon: 'lesson',
      title: l.booking?.style ? `${l.booking.style} lesson` : 'Lesson',
      time: lessonLabel(l.time, l.minutes),
      subtitle: [opts.ownerId ? db.yard.instructor : who, horseName(l.booking.horseId)].filter(Boolean).join(' · '),
      tone: 'forest',
      onPress: opts.yardView === 'staff' ? undefined : () => router.push({ pathname: '/lessons', params: { date: l.date } }),
    });
  }
  // Requests from horse owners: the yard and staff see every horse's, owners see their own.
  const ownerName = (id: string) => db.users.find((u) => u.id === id)?.name;
  const requestPress = (id: string) => () => router.push({ pathname: '/request', params: { id } });
  for (const r of on(db, 'requests') ? db.careRequests : []) {
    if (opts.ownerId && r.ownerId !== opts.ownerId) continue;
    if (!horseOk(r.horseId)) continue;
    items.push({
      id: `cr-${r.id}`,
      date: r.date,
      sortKey: r.at,
      icon:
        r.status === 'Done'
          ? 'check-circle'
          : r.status === 'Not done' || r.status === 'Cancelled'
            ? 'x-circle'
            : 'message-circle',
      title: `${horseName(r.horseId) ?? 'Horse'} · ${careLabel(r)}`,
      subtitle: [
        opts.ownerId ? undefined : horseWhere(db, r.horseId),
        opts.ownerId ? undefined : `From ${ownerName(r.ownerId) ?? 'owner'}`,
        r.status === 'Cancelled' && r.reason ? r.reason : undefined,
        opts.ownerId ? undefined : r.yardNote && `Note: ${r.yardNote}`,
      ]
        .filter(Boolean)
        .join(' · '),
      status: requestStatus(r.status, !!opts.ownerId),
      tone: r.status === 'Done' ? 'moss' : r.status === 'Not done' || r.status === 'Cancelled' ? 'rose' : 'saddle',
      onPress: requestPress(r.id),
      group: 'requests',
    });
  }
  for (const r of on(db, 'services') ? db.serviceRequests : []) {
    if (opts.ownerId && r.ownerId !== opts.ownerId) continue;
    if (!horseOk(r.horseId)) continue;
    const service = db.services.find((s) => s.id === r.serviceId);
    items.push({
      id: `sr-${r.id}`,
      date: r.date,
      sortKey: '~' + r.id,
      icon: r.status === 'Done' ? 'check-circle' : r.status === 'Cancelled' || r.status === 'Not done' ? 'x-circle' : 'extras',
      title: `${horseName(r.horseId) ?? 'Horse'} · ${withQty(service?.name ?? 'Extra service', r.quantity)}`,
      subtitle: [
        opts.ownerId ? undefined : horseWhere(db, r.horseId),
        opts.ownerId ? undefined : `${r.loggedBy ? 'For' : 'From'} ${ownerName(r.ownerId) ?? 'owner'}`,
        r.status === 'Cancelled' && r.reason ? r.reason : undefined,
        r.notes,
        opts.ownerId ? undefined : r.yardNote && `Note: ${r.yardNote}`,
      ]
        .filter(Boolean)
        .join(' · '),
      status: requestStatus(r.status, !!opts.ownerId),
      tone: r.status === 'Done' ? 'moss' : r.status === 'Cancelled' || r.status === 'Not done' ? 'rose' : 'saddle',
      onPress: requestPress(r.id),
      group: 'requests',
    });
  }
  return items.sort((a, b) => (a.date + a.sortKey < b.date + b.sortKey ? -1 : 1));
}

/** Where a request has got to, in the words of whoever's looking: an owner's is Pending until the yard accepts it. */
export function requestStatus(status: string, forOwner: boolean): NonNullable<AgendaItem['status']> {
  const label = forOwner
    ? requestStatusForOwner(status)
    : status === 'Sent' || status === 'Requested'
      ? 'New'
      : status === 'Confirmed' || status === 'Accepted'
        ? 'To do'
        : status;
  return {
    label,
    tone:
      status === 'Done' || (forOwner && label === 'Accepted')
        ? 'moss'
        : status === 'Not done' || status === 'Cancelled'
          ? 'rose'
          : 'saddle',
  };
}

/** What's on, in order, like a programme: the time, then what it is. Requests have where they've got to instead. */
export function AgendaList({ items, empty = 'Nothing planned.' }: { items: AgendaItem[]; empty?: string }) {
  if (!items.length)
    return (
      <Card list>
        <Small style={{ paddingVertical: 20 }}>{empty}</Small>
      </Card>
    );
  const colour = { moss: colors.forest, saddle: colors.saddle, rose: colors.rose, oat: colors.muted, forest: colors.forest };
  return (
    <Card list>
      {items.map((it, i) => (
        <ListItem
          key={it.id}
          last={i === items.length - 1}
          title={it.title}
          subtitle={it.subtitle}
          onPress={it.onPress}
          left={
            it.group ? (
              <IconBadge name={it.icon} tone={it.tone} size={40} />
            ) : (
              <View style={{ width: 50 }}>
                {it.time ? (
                  <Text style={[{ fontFamily: fonts.serif, fontSize: 18, lineHeight: 24, color: colors.ink }, tabular]}>
                    {it.time.split('–')[0]}
                  </Text>
                ) : (
                  <Small style={{ fontSize: 12.5, lineHeight: 16 }}>Any time</Small>
                )}
                {!!it.time?.includes('–') && (
                  <Small style={[{ fontSize: 12.5, lineHeight: 16 }, tabular]}>to {it.time.split('–')[1]}</Small>
                )}
              </View>
            )
          }
          right={
            it.status ? (
              <Pill tone={it.status.tone} label={it.status.label} />
            ) : (
              <Icon name={it.icon} size={21} color={colour[it.tone]} />
            )
          }
        />
      ))}
    </Card>
  );
}

/** Upcoming items grouped by day label, for home screens. */
export function UpcomingList({
  items,
  days = 7,
  from = today(),
  empty = 'A quiet week ahead.',
}: {
  items: AgendaItem[];
  days?: number;
  /** The first day to show. */
  from?: string;
  empty?: string;
}) {
  const end = addDays(from, days);
  const upcoming = items.filter((i) => !i.group && i.date >= from && i.date <= end);
  if (!upcoming.length)
    return (
      <Card list>
        <Small style={{ paddingVertical: 20 }}>{empty}</Small>
      </Card>
    );
  const groups = upcoming.reduce<Record<string, AgendaItem[]>>((acc, it) => {
    (acc[it.date] ||= []).push(it);
    return acc;
  }, {});
  return (
    <>
      {Object.keys(groups)
        .sort()
        .map((d) => (
          <View key={d} style={{ marginBottom: space.xl }}>
            <DayTitle date={d} />
            <AgendaList items={groups[d]} />
          </View>
        ))}
    </>
  );
}

/** "Today" or "Tomorrow" with the date beside it, or just the date. */
export function DayTitle({ date, style }: { date: string; style?: object }) {
  const near = relativeDay(date);
  const full = formatDate(date);
  return (
    <Row gap={7} style={[{ marginBottom: 7, alignItems: 'baseline' }, style]}>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 13.5, color: date === today() ? colors.forest : colors.ink }}>
        {near}
      </Text>
      {near !== full && <Small>{full}</Small>}
    </Row>
  );
}

/* Month calendar lives in ui.tsx so date fields can use it too. */
export { MonthCalendar } from './ui';

/** One week (Monday to Sunday) around the chosen day, with the month name to tap for the whole month. */
export function WeekCalendar({
  selected,
  onSelect,
  marked,
  month = false,
}: {
  selected: string;
  onSelect: (d: string) => void;
  marked: Record<string, string[]>;
  /** Always the whole month, where there's room for it. */
  month?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const sel = parseDate(selected);
  const monday = addDays(selected, -((sel.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const t = today();
  if (month) return <MonthCalendar selected={selected} onSelect={onSelect} marked={marked} />;
  if (open)
    return (
      <View>
        <MonthCalendar
          selected={selected}
          onSelect={(d) => {
            onSelect(d);
            setOpen(false);
          }}
          marked={marked}
        />
        <LinkText label="Show one week" onPress={() => setOpen(false)} style={{ alignSelf: 'center', marginTop: 8 }} />
      </View>
    );
  return (
    <Card style={{ padding: space.md, paddingBottom: 6 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
        <IconButton name="chevron-left" label="Previous week" onPress={() => onSelect(addDays(selected, -7))} />
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${MONTHS_LONG[sel.getMonth()]} ${sel.getFullYear()}. Show the whole month`}
          hitSlop={8}
          style={({ pressed }) => pressed && { opacity: 0.6 }}
        >
          <Row gap={6}>
            <Heading>
              {MONTHS_LONG[sel.getMonth()]} {sel.getFullYear()}
            </Heading>
            <Icon name="chevron-down" size={18} color={colors.saddle} />
          </Row>
        </Pressable>
        <IconButton name="chevron-right" label="Next week" onPress={() => onSelect(addDays(selected, 7))} />
      </Row>
      <View style={{ flexDirection: 'row' }} aria-hidden>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={styles.weekday}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {week.map((d) => (
          <DayCell
            key={d}
            date={d}
            selected={d === selected}
            today={d === t}
            dots={marked[d]}
            onPress={onSelect}
            width={`${100 / 7}%`}
          />
        ))}
      </View>
    </Card>
  );
}

export function markedDays(items: AgendaItem[]): Record<string, string[]> {
  const col = { moss: colors.forestSoft, saddle: colors.saddle, rose: colors.rose, oat: colors.taupe, forest: colors.forest };
  const out: Record<string, string[]> = {};
  for (const it of items) {
    const arr = (out[it.date] ||= []);
    if (!arr.includes(col[it.tone])) arr.push(col[it.tone]);
  }
  return out;
}

/** The diary tab for both roles: calendar, the chosen day's plan, and actions. */
export function Diary({
  items,
  add,
  onRequests,
  upcoming,
}: {
  items: AgendaItem[];
  /** What can be put in the diary on the chosen day. */
  add: (day: string) => (MenuItem | false)[];
  /** Shows every booking from today on in a list under the day (horse owners). */
  upcoming?: boolean;
  /** Opens the day's request list (yard owner and staff). */
  onRequests?: (day: string) => void;
}) {
  const [day, setDay] = useState(today());
  const wide = useWide();
  const marked = useMemo(() => markedDays(items), [items]);
  const dayItems = items.filter((i) => i.date === day && !i.group);
  const dayRequests = items.filter((i) => i.date === day && i.group === 'requests');
  const tones = new Set(items.map((i) => i.tone));

  const calendar = (
    <>
      <WeekCalendar selected={day} onSelect={setDay} marked={marked} month={wide} />
      <Row style={{ marginTop: 10, marginBottom: 22, flexWrap: 'wrap', justifyContent: 'center' }} gap={12}>
        {tones.has('saddle') && <Legend colour={colors.saddle} label="Yard" />}
        {tones.has('rose') && <Legend colour={colors.rose} label="Vet" />}
        {tones.has('moss') && <Legend colour={colors.forestSoft} label="Farrier & care" />}
        {tones.has('forest') && <Legend colour={colors.forest} label="Lessons" />}
        {tones.has('oat') && <Legend colour={colors.taupe} label="Arena" />}
      </Row>
    </>
  );
  const plan = (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: 10, minHeight: 40 }}>
        <Row gap={8} style={{ alignItems: 'baseline', flexShrink: 1 }}>
          <Heading>{relativeDay(day)}</Heading>
          {relativeDay(day) !== formatDate(day) && <Small>{formatDate(day)}</Small>}
        </Row>
        <Row gap={space.md}>
          {day !== today() && <LinkText label="Today" onPress={() => setDay(today())} />}
          <MenuButton icon="plus" label="Add" title="Add to the diary" note={dateInWords(day)} items={add(day)} />
        </Row>
      </Row>
      <AgendaList items={dayItems} empty="Nothing in the diary for this day." />
      {dayRequests.length > 0 && (
        <Section
          title="Requests"
          action={onRequests && { label: 'Tick off & add notes', onPress: () => onRequests(day) }}
          style={{ marginTop: space.xl }}
        >
          <AgendaList items={dayRequests} />
        </Section>
      )}
      {upcoming && (
        <Section title="Coming up" style={{ marginTop: space.xl }}>
          {/* Bookings only: lessons, visits and yard events. Arena closures stay on the calendar. */}
          <UpcomingList items={items.filter((i) => !i.id.startsWith('b-'))} days={366} empty="No bookings coming up." />
        </Section>
      )}
    </>
  );
  if (wide)
    return (
      <Row gap={32} style={{ alignItems: 'flex-start' }}>
        <View style={{ width: 400 }}>{calendar}</View>
        <View style={{ flex: 1 }}>{plan}</View>
      </Row>
    );
  return (
    <>
      {calendar}
      {plan}
    </>
  );
}

function Legend({ colour, label }: { colour: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colour }} />
      <Small style={{ fontSize: 12 }}>{label}</Small>
    </Row>
  );
}

/* ---------- Day strip: the next few weeks, one tap per day ---------- */

export function DayStrip({
  value,
  onChange,
  days = 21,
  marked = {},
  markLabel = 'free',
}: {
  value: string;
  onChange: (d: string) => void;
  days?: number;
  marked?: Record<string, number>; // date -> count shown as a small figure
  markLabel?: string;
}) {
  const [month, setMonth] = useState(false);
  // There's no swiping with a mouse, so on a wide screen arrows step through a week at a time.
  const wide = useWide();
  const [from, setFrom] = useState(0);
  const list = Array.from({ length: wide ? 11 : days }, (_, i) => addDays(today(), (wide ? from : 0) + i));
  // A day chosen from the month that isn't in the strip goes at whichever end it belongs.
  if (value < list[0]) list.unshift(value);
  else if (value > list[list.length - 1]) list.push(value);
  const dots = Object.fromEntries(
    Object.entries(marked)
      .filter(([, n]) => n > 0)
      .map(([d]) => [d, [colors.saddle]]),
  );
  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <Heading>
          {MONTHS_LONG[parseDate(value).getMonth()]} {parseDate(value).getFullYear()}
        </Heading>
        <Row gap={2}>
          <LinkText
            icon="calendar"
            label="Month view"
            onPress={() => setMonth(true)}
            style={{ marginRight: wide ? space.sm : 0 }}
          />
          {wide && (
            <>
              <IconButton
                name="chevron-left"
                label="Earlier days"
                disabled={from <= 0}
                onPress={() => setFrom(Math.max(0, from - 7))}
              />
              <IconButton name="chevron-right" label="Later days" onPress={() => setFrom(from + 7)} />
            </>
          )}
        </Row>
      </Row>
      <Sheet visible={month} onClose={() => setMonth(false)} title="Pick a day">
        <MonthCalendar
          plain
          selected={value}
          onSelect={(d) => {
            onChange(d);
            setMonth(false);
          }}
          marked={dots}
        />
      </Sheet>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.sm, paddingBottom: space.md, paddingTop: 2, paddingHorizontal: 1 }}
      >
        {list.map((d) => {
          const sel = d === value;
          const n = marked[d] ?? 0;
          return (
            <Pressable
              key={d}
              onPress={() => onChange(d)}
              accessibilityRole="button"
              accessibilityLabel={`${formatDate(d)}${n ? `, ${n} ${markLabel}` : ''}`}
              accessibilityState={{ selected: sel }}
              style={({ pressed, hovered }: Press) => [
                {
                  width: 58,
                  paddingVertical: 9,
                  alignItems: 'center',
                  borderRadius: radius.sm,
                  backgroundColor: sel ? colors.forest : colors.paper,
                  borderWidth: 1,
                  borderColor: sel ? colors.forest : colors.line,
                },
                eased,
                hovered && !sel && { borderColor: colors.brass },
                pressed && pressedStyle,
              ]}
            >
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 11.5, color: sel ? colors.cream : colors.muted }}>
                {d === today() ? 'Today' : formatDate(d).split(' ')[0]}
              </Text>
              <Text
                style={[
                  { fontFamily: fonts.serif, fontSize: 21, lineHeight: 28, color: sel ? colors.cream : colors.ink },
                  lining,
                ]}
              >
                {parseDate(d).getDate()}
              </Text>
              <Text
                style={{ fontFamily: fonts.sansBold, fontSize: 10.5, lineHeight: 14, color: sel ? colors.cream : colors.saddle }}
              >
                {n ? `${n} ${markLabel}` : ' '}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}

/* ---------- Running tally ---------- */

export function BalanceCard({
  amount,
  label,
  note,
  onPress,
  children,
}: {
  amount: number;
  label: string;
  /** In place of the usual line under the amount. */
  note?: string;
  onPress?: () => void;
  children?: React.ReactNode;
}) {
  const owed = amount > 0.005;
  return (
    <Card tone="forest" onPress={onPress} style={{ paddingVertical: 24, paddingHorizontal: 24 }}>
      <Row gap={space.md}>
        <View style={{ flex: 1 }}>
          <Small style={{ color: colors.brassPale }}>{label}</Small>
          <Figure size={40} color={colors.cream}>
            {money(amount)}
          </Figure>
          <Small style={{ color: colors.cream, opacity: 0.85, marginTop: 2 }}>
            {note ?? (owed ? 'Outstanding balance' : amount < -0.005 ? 'In credit' : 'All settled, thank you')}
          </Small>
        </View>
        {onPress && <Icon name="chevron-right" size={18} color={colors.brassPale} />}
      </Row>
      {children}
    </Card>
  );
}

export function LedgerList({ db, ownerId }: { db: DB; ownerId: string }) {
  const rows = ledger(db, ownerId).reverse();
  if (!rows.length)
    return (
      <Card>
        <Empty icon="file-text" text="No invoices or payments yet." />
      </Card>
    );
  return (
    <LongList
      items={rows}
      row={(r, last) => (
        <ListItem
          last={last}
          title={r.label}
          subtitle={formatDate(r.date, { year: true })}
          onPress={r.kind === 'invoice' ? () => router.push(`/invoice/${r.refId}`) : undefined}
          left={
            <IconBadge
              name={r.kind === 'invoice' ? 'file-text' : 'check'}
              tone={r.kind === 'invoice' ? 'saddle' : 'moss'}
              size={38}
            />
          }
          right={
            <View style={{ alignItems: 'flex-end' }}>
              <Strong style={[tabular, { color: r.amount < 0 ? colors.forest : colors.ink }]}>
                {r.amount < 0 ? `− ${money(-r.amount)}` : money(r.amount)}
              </Strong>
              <Small style={tabular}>Balance {money(r.balance)}</Small>
            </View>
          }
        />
      )}
    />
  );
}

/** One number that matters, and a tap to what's behind it. */
export function Stat({
  value,
  label,
  onPress,
  alert,
  icon,
}: {
  value: string | number;
  label: string;
  onPress?: () => void;
  alert?: boolean;
  icon?: IconName;
}) {
  return (
    <Card
      onPress={onPress}
      tone={alert ? 'rose' : 'paper'}
      label={`${label}: ${value}`}
      style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 14 }}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Figure size={28} color={alert ? colors.rose : colors.forest}>
          {value}
        </Figure>
        {icon && <Icon name={icon} size={17} color={alert ? colors.rose : colors.taupe} />}
      </Row>
      <Small>{label}</Small>
    </Card>
  );
}

/* ---------- The latest notice ---------- */

/** One line near the top of the home pages: the pinned notice, or the newest, and how many more there are to read. */
export function LatestNotice({ db }: { db: DB }) {
  const items = [...db.updates].sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.date < b.date ? 1 : -1));
  if (!items.length) return null;
  const [u, ...more] = items;
  return (
    <Pressable
      onPress={() => router.push('/noticeboard')}
      accessibilityRole="link"
      accessibilityLabel={`Noticeboard: ${u.title}. ${more.length ? `${more.length} more. ` : ''}Open the noticeboard`}
      style={({ pressed, hovered }: Press) => [
        { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 28 },
        eased,
        (pressed || hovered) && { opacity: 0.7 },
      ]}
    >
      <Icon name="megaphone" size={22} color={colors.saddle} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={styles.listTitle}>
          {u.title}
        </Text>
        <Small>
          Noticeboard · {relativeDay(u.date)}
          {more.length ? ` · ${more.length} more` : ''}
        </Small>
      </View>
      <Icon name="chevron-right" size={15} color={colors.faint} />
    </Pressable>
  );
}
