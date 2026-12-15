import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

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
  toISODate,
} from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

import { Body, Card, Empty, Eyebrow, Heading, HorseAvatar, Icon, IconName, ListItem, Pill, Row, Small, Title } from './ui';
import { on } from '@/data/features';
import { requestStatusForOwner } from '@/data/requests';
import { BrandMark } from './AppHeader';

/* ---------- Brand header for the home tabs ---------- */

export function BrandHeader({
  greeting,
  subtitle,
  onAvatar,
  bell,
}: {
  greeting: string;
  subtitle: string;
  onAvatar?: () => void;
  bell?: { count: number; onPress: () => void };
}) {
  return (
    <View style={{ marginBottom: space.xl }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.lg }}>
        <BrandMark />
        <Row gap={18}>
          {bell && (
            <Pressable onPress={bell.onPress} hitSlop={10} accessibilityLabel={`Notifications, ${bell.count} unread`}>
              <Icon name="bell" color={colors.forestSoft} />
              {bell.count > 0 && (
                <View
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -8,
                    minWidth: 17,
                    height: 17,
                    paddingHorizontal: 4,
                    borderRadius: 9,
                    backgroundColor: colors.saddle,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 10, color: colors.cream }}>{bell.count}</Text>
                </View>
              )}
            </Pressable>
          )}
          {onAvatar && (
            <Pressable onPress={onAvatar} hitSlop={10}>
              <Icon name="settings" color={colors.forestSoft} />
            </Pressable>
          )}
        </Row>
      </Row>
      <Title>{greeting}</Title>
      <Body muted>{subtitle}</Body>
    </View>
  );
}

export function greeting(name: string): string {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${name.split(' ')[0]}`;
}

/* ---------- Horse card ---------- */

export function HorseCard({ horse, db, showOwner }: { horse: Horse; db: DB; showOwner?: boolean }) {
  const stable = db.stables.find((s) => s.id === horse.stableId);
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const nextVisit = db.visits
    .filter((v) => v.horseId === horse.id && !v.done && v.date >= today())
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  return (
    <Card onPress={() => router.push(`/horse/${horse.id}`)} style={{ marginBottom: space.md }}>
      <Row gap={space.md}>
        <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={56} />
        <View style={{ flex: 1 }}>
          <Heading>{horse.name}</Heading>
          <Small>{[horse.colour, horse.breed, `${horse.heightHands}hh`].filter(Boolean).join(' · ')}</Small>
          {showOwner && owner && <Small>{[owner.name, owner.phone].filter(Boolean).join(' · ')}</Small>}
        </View>
        <Icon name="chevron-right" color={colors.faint} />
      </Row>
      <Row style={{ marginTop: space.md, flexWrap: 'wrap' }} gap={6}>
        {horse.underVetCare && <Pill tone="rose" icon="plus-circle" label="Under vet care" />}
        <Pill tone="moss" label={`${horse.livery} livery`} />
        {(stable || horseBarn(db, horse)) && <Pill label={stable ? `${stable.block} · ${stable.name}` : horseBarn(db, horse)!} />}
        {nextVisit && <Pill tone="saddle" label={`${nextVisit.kind} · ${relativeDay(nextVisit.date)}`} />}
      </Row>
    </Card>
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
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, flex: 1 }}>{u.title}</Text>
            {u.pinned && <Icon name="bookmark" size={14} color={colors.saddle} />}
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
              ? 'coffee'
              : e.kind === 'Yard'
                ? 'flag'
                : 'calendar',
      title: e.title,
      subtitle: [e.kind, eventTime(e), e.arena, e.location !== e.arena ? e.location : undefined].filter(Boolean).join(' · '),
      tone: 'saddle',
      onPress: () => router.push(`/event/${e.id}`),
    });
  }
  for (const v of db.visits) {
    if (!horseOk(v.horseId)) continue;
    items.push({
      id: `v-${v.id}`,
      date: v.date,
      sortKey: v.time ?? '00:00',
      icon: v.kind === 'Vet' ? 'plus-circle' : v.kind === 'Farrier' ? 'tool' : 'activity',
      title: `${v.kind} · ${horseName(v.horseId) ?? ''}`,
      subtitle: [v.time, v.practitioner, v.done ? 'Done' : undefined, v.paymentProof ? 'Paid ✓' : undefined]
        .filter(Boolean)
        .join(' · '),
      tone: v.kind === 'Vet' ? 'rose' : 'moss',
      onPress: () => router.push({ pathname: '/visit', params: { id: v.id } }),
    });
  }
  // Arena time the yard has blocked out. Back-to-back hours with the same reason show as one entry.
  // Horse owners see these too, so they know when an arena is unavailable.
  const blocks = [...(on(db, 'arenas') ? db.bookings : [])].sort((a, b) =>
    a.arena + a.date + String(a.hour).padStart(2, '0') < b.arena + b.date + String(b.hour).padStart(2, '0') ? -1 : 1,
  );
  for (let i = 0; i < blocks.length; ) {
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
      title: `${first.arena} · ${hourLabel(first.hour)}–${hourLabel(end)}`,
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
      icon: 'user-check',
      title: `Lesson · ${lessonLabel(l.time, l.minutes)}${l.booking?.style ? ` · ${l.booking.style}` : ''}`,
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
            : 'message-square',
      title: `${horseName(r.horseId) ?? 'Horse'} · ${careLabel(r)}`,
      subtitle: [
        opts.ownerId ? undefined : horseWhere(db, r.horseId),
        opts.ownerId ? undefined : `From ${ownerName(r.ownerId) ?? 'owner'}`,
        r.status === 'Cancelled' && r.reason
          ? `Cancelled: ${r.reason}`
          : opts.ownerId
            ? requestStatusForOwner(r.status)
            : r.status === 'Sent'
              ? 'New'
              : r.status,
        opts.ownerId ? undefined : r.yardNote && `Note: ${r.yardNote}`,
      ]
        .filter(Boolean)
        .join(' · '),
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
      icon:
        r.status === 'Done' ? 'check-circle' : r.status === 'Cancelled' || r.status === 'Not done' ? 'x-circle' : 'shopping-bag',
      title: `${horseName(r.horseId) ?? 'Horse'} · ${service?.name ?? 'Extra service'}`,
      subtitle: [
        opts.ownerId ? undefined : horseWhere(db, r.horseId),
        opts.ownerId ? undefined : `From ${ownerName(r.ownerId) ?? 'owner'}`,
        r.status === 'Cancelled' && r.reason ? `Cancelled: ${r.reason}` : r.status,
        r.notes,
        opts.ownerId ? undefined : r.yardNote && `Note: ${r.yardNote}`,
      ]
        .filter(Boolean)
        .join(' · '),
      tone: r.status === 'Done' ? 'moss' : r.status === 'Cancelled' || r.status === 'Not done' ? 'rose' : 'saddle',
      onPress: requestPress(r.id),
      group: 'requests',
    });
  }
  return items.sort((a, b) => (a.date + a.sortKey < b.date + b.sortKey ? -1 : 1));
}

export function AgendaList({ items, empty = 'Nothing planned.' }: { items: AgendaItem[]; empty?: string }) {
  if (!items.length) return <Empty icon="sun" text={empty} />;
  const toneBg = { moss: colors.moss, saddle: colors.saddleSoft, rose: colors.roseSoft, oat: colors.oat, forest: colors.forest };
  const toneFg = { moss: colors.forest, saddle: colors.saddle, rose: colors.rose, oat: colors.muted, forest: colors.cream };
  return (
    <Card style={{ paddingVertical: 0 }}>
      {items.map((it, i) => (
        <ListItem
          key={it.id}
          last={i === items.length - 1}
          title={it.title}
          subtitle={it.subtitle}
          onPress={it.onPress}
          left={
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: toneBg[it.tone],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={it.icon} size={16} color={toneFg[it.tone]} />
            </View>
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
  empty = 'A quiet week ahead.',
}: {
  items: AgendaItem[];
  days?: number;
  empty?: string;
}) {
  const t = today();
  const end = addDays(t, days);
  const upcoming = items.filter((i) => !i.group && i.date >= t && i.date <= end);
  if (!upcoming.length) return <Empty icon="sun" text={empty} />;
  const groups = upcoming.reduce<Record<string, AgendaItem[]>>((acc, it) => {
    (acc[it.date] ||= []).push(it);
    return acc;
  }, {});
  return (
    <>
      {Object.keys(groups)
        .sort()
        .map((d) => (
          <View key={d} style={{ marginBottom: space.md }}>
            <Small style={{ marginBottom: 6, fontFamily: fonts.sansMedium }}>{relativeDay(d)}</Small>
            <AgendaList items={groups[d]} />
          </View>
        ))}
    </>
  );
}

/* ---------- Month calendar ---------- */

export function MonthCalendar({
  selected,
  onSelect,
  marked,
}: {
  selected: string;
  onSelect: (d: string) => void;
  marked: Record<string, string[]>; // date -> dot colours
}) {
  const [cursor, setCursor] = useState(() => {
    const d = parseDate(selected);
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const daysIn = new Date(cursor.y, cursor.m + 1, 0).getDate();
    const out: (string | null)[] = Array(offset).fill(null);
    for (let i = 1; i <= daysIn; i++) out.push(toISODate(new Date(cursor.y, cursor.m, i)));
    while (out.length % 7) out.push(null);
    return out;
  }, [cursor]);
  const move = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };
  const t = today();

  return (
    <Card style={{ padding: space.md }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <Pressable onPress={() => move(-1)} hitSlop={10} style={{ padding: 6 }}>
          <Icon name="chevron-left" color={colors.forest} />
        </Pressable>
        <Heading>
          {MONTHS_LONG[cursor.m]} {cursor.y}
        </Heading>
        <Pressable onPress={() => move(1)} hitSlop={10} style={{ padding: 6 }}>
          <Icon name="chevron-right" color={colors.forest} />
        </Pressable>
      </Row>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.sansMedium, fontSize: 11, color: colors.faint }}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
        {cells.map((c, i) => {
          const isSel = c === selected;
          const isToday = c === t;
          return (
            <Pressable
              key={i}
              disabled={!c}
              onPress={() => c && onSelect(c)}
              style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4 }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSel ? colors.forest : 'transparent',
                  borderWidth: isToday && !isSel ? 1 : 0,
                  borderColor: colors.forest,
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.sansMedium,
                    fontSize: 14,
                    color: isSel ? colors.cream : c ? colors.ink : 'transparent',
                  }}
                >
                  {c ? parseDate(c).getDate() : ''}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 2, height: 6, marginTop: 2 }}>
                {(c ? (marked[c] ?? []) : []).slice(0, 3).map((col, j) => (
                  <View key={j} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** One week (Monday to Sunday) around the chosen day, with the month name to tap for the whole month. */
export function WeekCalendar({
  selected,
  onSelect,
  marked,
}: {
  selected: string;
  onSelect: (d: string) => void;
  marked: Record<string, string[]>;
}) {
  const [open, setOpen] = useState(false);
  const sel = parseDate(selected);
  const monday = addDays(selected, -((sel.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const t = today();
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
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityRole="button"
          hitSlop={8}
          style={{ alignSelf: 'center', marginTop: 6 }}
        >
          <Small style={{ color: colors.saddle, fontFamily: fonts.sansMedium }}>Show one week</Small>
        </Pressable>
      </View>
    );
  return (
    <Card style={{ padding: space.md }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <Pressable
          onPress={() => onSelect(addDays(selected, -7))}
          hitSlop={10}
          style={{ padding: 6 }}
          accessibilityLabel="Previous week"
        >
          <Icon name="chevron-left" color={colors.forest} />
        </Pressable>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Open month view" hitSlop={8}>
          <Row gap={6}>
            <Heading>
              {MONTHS_LONG[sel.getMonth()]} {sel.getFullYear()}
            </Heading>
            <Icon name="chevron-down" size={18} color={colors.forest} />
          </Row>
        </Pressable>
        <Pressable
          onPress={() => onSelect(addDays(selected, 7))}
          hitSlop={10}
          style={{ padding: 6 }}
          accessibilityLabel="Next week"
        >
          <Icon name="chevron-right" color={colors.forest} />
        </Pressable>
      </Row>
      <View style={{ flexDirection: 'row' }}>
        {week.map((d, i) => {
          const isSel = d === selected;
          return (
            <Pressable key={d} onPress={() => onSelect(d)} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 11, color: colors.faint }}>
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}
              </Text>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  marginTop: 4,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isSel ? colors.forest : 'transparent',
                  borderWidth: d === t && !isSel ? 1 : 0,
                  borderColor: colors.forest,
                }}
              >
                <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: isSel ? colors.cream : colors.ink }}>
                  {parseDate(d).getDate()}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 2, height: 6, marginTop: 2 }}>
                {(marked[d] ?? []).slice(0, 3).map((col, j) => (
                  <View key={j} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

export function markedDays(items: AgendaItem[]): Record<string, string[]> {
  const col = { moss: colors.forestSoft, saddle: colors.saddle, rose: colors.rose, oat: colors.faint, forest: colors.forest };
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
  actions,
  onRequests,
  upcoming,
}: {
  items: AgendaItem[];
  actions: React.ReactNode;
  /** Shows every booking from today on in a list under the day (horse owners). */
  upcoming?: boolean;
  /** Opens the day's request list (yard owner and staff). */
  onRequests?: (day: string) => void;
}) {
  const [day, setDay] = useState(today());
  const marked = useMemo(() => markedDays(items), [items]);
  const dayItems = items.filter((i) => i.date === day && !i.group);
  const dayRequests = items.filter((i) => i.date === day && i.group === 'requests');
  return (
    <>
      <WeekCalendar selected={day} onSelect={setDay} marked={marked} />
      <Row style={{ marginTop: space.md, marginBottom: space.lg, flexWrap: 'wrap' }}>{actions}</Row>
      <Eyebrow style={{ marginBottom: space.sm }}>
        {relativeDay(day) === formatDate(day) ? formatDate(day) : `${relativeDay(day)} · ${formatDate(day)}`}
      </Eyebrow>
      <AgendaList items={dayItems} empty="Nothing in the diary for this day." />
      {dayRequests.length > 0 && (
        <>
          <Row style={{ marginTop: space.lg, marginBottom: space.sm, justifyContent: 'space-between' }}>
            <Eyebrow>{`Requests · ${dayRequests.length}`}</Eyebrow>
            {onRequests && (
              <Pressable onPress={() => onRequests(day)} accessibilityRole="button" hitSlop={8}>
                <Small style={{ color: colors.saddle, fontFamily: fonts.sansMedium }}>Tick off & add notes</Small>
              </Pressable>
            )}
          </Row>
          <AgendaList items={dayRequests} />
        </>
      )}
      {upcoming && (
        <>
          <Eyebrow style={{ marginTop: space.xl, marginBottom: space.sm }}>Coming up</Eyebrow>
          {/* Bookings only: lessons, visits and yard events. Arena closures stay on the calendar. */}
          <UpcomingList items={items.filter((i) => !i.id.startsWith('b-'))} days={366} empty="No bookings coming up." />
        </>
      )}
      <Row style={{ marginTop: space.md, flexWrap: 'wrap' }} gap={12}>
        <Legend colour={colors.saddle} label="Yard events" />
        <Legend colour={colors.rose} label="Vet" />
        <Legend colour={colors.forestSoft} label="Farrier, physio & more" />
        <Legend colour={colors.forest} label="Lessons" />
        <Legend colour={colors.faint} label="Arena" />
      </Row>
    </>
  );
}

function Legend({ colour, label }: { colour: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colour }} />
      <Small>{label}</Small>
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
  const list = Array.from({ length: days }, (_, i) => addDays(today(), i));
  const dots = Object.fromEntries(
    Object.entries(marked)
      .filter(([, n]) => n > 0)
      .map(([d]) => [d, [colors.saddle]]),
  );
  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <Small style={{ fontFamily: fonts.sansMedium }}>
          {MONTHS_LONG[parseDate(value).getMonth()]} {parseDate(value).getFullYear()}
        </Small>
        <Pressable onPress={() => setMonth(true)} accessibilityRole="button" hitSlop={8}>
          <Row gap={4}>
            <Icon name="calendar" size={14} color={colors.saddle} />
            <Small style={{ color: colors.saddle, fontFamily: fonts.sansMedium }}>Month view</Small>
          </Row>
        </Pressable>
      </Row>
      <Modal transparent visible={month} animationType="fade" onRequestClose={() => setMonth(false)}>
        <Pressable
          onPress={() => setMonth(false)}
          style={{ flex: 1, backgroundColor: 'rgba(27,53,38,0.45)', justifyContent: 'center', padding: space.lg }}
        >
          <Pressable style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
            <MonthCalendar
              selected={value}
              onSelect={(d) => {
                onChange(d);
                setMonth(false);
              }}
              marked={dots}
            />
          </Pressable>
        </Pressable>
      </Modal>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }}
      >
        {list.map((d) => {
          const sel = d === value;
          const n = marked[d] ?? 0;
          return (
            <Pressable
              key={d}
              onPress={() => onChange(d)}
              style={{
                width: 56,
                paddingVertical: 8,
                alignItems: 'center',
                borderRadius: radius.md,
                backgroundColor: sel ? colors.forest : colors.paper,
                borderWidth: 0.5,
                borderColor: sel ? colors.forest : colors.stone,
              }}
            >
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 11, color: sel ? colors.cream : colors.muted }}>
                {formatDate(d).split(' ')[0]}
              </Text>
              <Text style={{ fontFamily: fonts.serif, fontSize: 20, color: sel ? colors.cream : colors.ink }}>
                {parseDate(d).getDate()}
              </Text>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 10, color: sel ? colors.cream : colors.saddle, height: 13 }}>
                {n ? `${n} ${markLabel}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}

/* ---------- Running tally ---------- */

export function BalanceCard({ amount, label, onPress }: { amount: number; label: string; onPress?: () => void }) {
  const owed = amount > 0.005;
  return (
    <Card tone="forest" onPress={onPress}>
      <Eyebrow style={{ color: colors.cream, opacity: 0.8 }}>{label}</Eyebrow>
      <Text style={{ fontFamily: fonts.serif, fontSize: 40, color: colors.cream, marginTop: 4 }}>{money(amount)}</Text>
      <Small style={{ color: colors.cream, opacity: 0.8 }}>
        {owed ? 'Outstanding balance' : amount < -0.005 ? 'In credit' : 'All settled — thank you'}
      </Small>
    </Card>
  );
}

export function LedgerList({ db, ownerId }: { db: DB; ownerId: string }) {
  const rows = ledger(db, ownerId).reverse();
  if (!rows.length) return <Empty icon="file-text" text="No invoices or payments yet." />;
  return (
    <Card style={{ paddingVertical: 0 }}>
      {rows.map((r, i) => (
        <Pressable
          key={r.id}
          onPress={r.kind === 'invoice' ? () => router.push(`/invoice/${r.refId}`) : undefined}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: space.md,
            gap: space.md,
            borderBottomWidth: i === rows.length - 1 ? 0 : 0.5,
            borderBottomColor: colors.stone,
          }}
        >
          <Icon
            name={r.kind === 'invoice' ? 'file-text' : 'check-circle'}
            color={r.kind === 'invoice' ? colors.saddle : colors.forestSoft}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.sansMedium, fontSize: 15, color: colors.ink }}>{r.label}</Text>
            <Small>{formatDate(r.date, { year: true })}</Small>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: r.amount < 0 ? colors.forestSoft : colors.ink }}>
              {r.amount < 0 ? `− ${money(-r.amount)}` : money(r.amount)}
            </Text>
            <Small>Balance {money(r.balance)}</Small>
          </View>
        </Pressable>
      ))}
    </Card>
  );
}

export const statBoxStyle = {
  flex: 1,
  backgroundColor: colors.paper,
  borderRadius: radius.md,
  borderWidth: 0.5,
  borderColor: colors.stone,
  padding: space.md,
} as const;

export function Stat({
  value,
  label,
  onPress,
  alert,
}: {
  value: string | number;
  label: string;
  onPress?: () => void;
  alert?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[statBoxStyle, alert && { backgroundColor: colors.roseSoft, borderColor: colors.roseSoft }]}
    >
      <Text style={{ fontFamily: fonts.serif, fontSize: 30, color: alert ? colors.rose : colors.forest }}>{value}</Text>
      <Small>{label}</Small>
    </Pressable>
  );
}

/* ---------- Noticeboard ticker ---------- */

/** A slim strip at the top of Today that cycles through the latest notices. Tap to open the noticeboard. */
export function NoticeTicker({ db }: { db: DB }) {
  const items = [...db.updates]
    .sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.date < b.date ? 1 : -1))
    .slice(0, 5);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % items.length), 4500);
    return () => clearInterval(id);
  }, [items.length]);
  if (!items.length) return null;
  const u = items[i % items.length];
  return (
    <Pressable
      onPress={() => router.push('/noticeboard')}
      accessibilityRole="link"
      accessibilityLabel={`Noticeboard: ${u.title}. Open the noticeboard`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingVertical: 8,
        paddingHorizontal: space.md,
        marginBottom: space.lg,
        borderRadius: 999,
        backgroundColor: colors.saddleSoft,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Icon name={u.pinned ? 'bookmark' : 'clipboard'} size={14} color={colors.saddle} />
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 1.4, color: colors.saddle }}>NOTICE</Text>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink }}>
        {u.title}
      </Text>
      {items.length > 1 && (
        <Text style={{ fontFamily: fonts.sans, fontSize: 11, color: colors.muted }}>
          {(i % items.length) + 1}/{items.length}
        </Text>
      )}
      <Icon name="chevron-right" size={14} color={colors.saddle} />
    </Pressable>
  );
}
