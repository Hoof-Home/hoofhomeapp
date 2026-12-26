import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Tip } from '@/components/help';
import { MoreMenu } from '@/components/MoreMenu';
import { Sheet } from '@/components/Sheet';
import { DayStrip, HorsePicker } from '@/components/shared';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Chip,
  Chips,
  Empty,
  Field,
  FieldLabel,
  LinkText,
  ListItem,
  LongList,
  Pill,
  Row,
  Screen,
  Section,
  Segmented,
  Select,
  Small,
  Spacer,
  Stepper,
  Strong,
  Toggle,
  confirm,
  styles as ui,
} from '@/components/ui';
import { useRoomy } from '@/components/useWide';
import {
  arenaTaken,
  bookLesson,
  byTime,
  cancelLesson,
  freeTimes,
  lessonStyles,
  lessonWhen,
  offerLessons,
  repeatLessons,
  stillToCome,
} from '@/data/lessons';
import { useMe, useStore } from '@/data/store';
import { type DB, LESSON_STYLES, type Lesson, type LessonStyle } from '@/data/types';
import {
  LESSON_LENGTHS,
  addDays,
  formatDate,
  lessonCost,
  lessonLabel,
  lessonPriceList,
  money,
  personName,
  plural,
  relativeDay,
  today,
} from '@/data/util';
import { colors, fonts, space, tabular } from '@/theme';

/** Lessons: the yard owner puts up times for flatwork, jumping or either, and horse owners book them. */
function Lessons() {
  const me = useMe();
  return (
    <>
      <Stack.Screen options={{ title: me.role === 'yard' ? 'Lessons' : 'Book a lesson' }} />
      {me.role === 'yard' ? <YardLessons /> : <OwnerLessons />}
    </>
  );
}

const DAYS_AHEAD = 60;
const weekdayName = (date: string) =>
  ({ Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' })[
    formatDate(date).split(' ')[0]
  ] ?? '';
const dayTitle = (date: string) =>
  relativeDay(date) === formatDate(date) ? formatDate(date) : `${relativeDay(date)}, ${formatDate(date)}`;
/** "with Kate in the outdoor arena" */
const whereText = (db: DB) => `with ${db.yard.instructor || 'the yard'} in the ${db.yard.lessonArena.toLowerCase()}`;

/** How many lessons that pass a test there are on each of the coming days. */
function countByDay(db: DB, test: (l: Lesson) => boolean): Record<string, number> {
  const end = addDays(today(), DAYS_AHEAD);
  const out: Record<string, number> = {};
  for (const l of db.lessons) if (l.date >= today() && l.date <= end && test(l)) out[l.date] = (out[l.date] ?? 0) + 1;
  return out;
}

function TimeBlock({ lesson: l }: { lesson: Lesson }) {
  return (
    <View style={{ width: 52 }}>
      <Text style={[{ fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 21, color: colors.ink }, tabular]}>{l.time}</Text>
      <Small>{l.minutes ?? 30} min</Small>
    </View>
  );
}

/* ---------------- Yard owner: put up times, and see who's booked them ---------------- */

function YardLessons() {
  const params = useLocalSearchParams<{ date?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const roomy = useRoomy();
  const [date, setDate] = useState(params.date ?? today());
  const [adding, setAdding] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [booking, setBooking] = useState<string>();
  const lessons = db.lessons.filter((l) => l.date === date).sort(byTime);
  const free = lessons.filter((l) => !l.booking);
  const booked = lessons.length - free.length;
  const coming = db.lessons.filter((l) => l.booking && stillToCome(l)).sort(byTime);
  const lesson = db.lessons.find((l) => l.id === booking);
  const past = date < today();

  const cancel = (l: Lesson) => {
    const first = personName(db, l.booking!.ownerId).split(' ')[0];
    const inv = db.invoices.find((i) => i.sources?.lessons.includes(l.id));
    confirm(
      `Cancel ${first}’s lesson on ${lessonWhen(l)}? They’ll be told, and the time will be free to book again.${inv ? ` It’s on ${inv.number}, so take it off there too if you’re not charging for it.` : ''}`,
      () => {
        mutate((d) => cancelLesson(d, l.id, me.id));
        toast(`Cancelled. ${first} has been told`);
      },
      'Cancel lesson',
    );
  };
  const takeAway = (gone: Lesson[], words: string) => {
    const ids = new Set(gone.map((l) => l.id));
    mutate((d) => {
      d.lessons = d.lessons.filter((l) => !ids.has(l.id) || !!l.booking);
    });
    toast(words, { undo: () => mutate((d) => void d.lessons.push(...gone)) });
  };

  const day = (
    <Section
      title={dayTitle(date)}
      note={
        lessons.length
          ? [booked && `${booked} booked`, free.length && `${free.length} free`].filter(Boolean).join(', ')
          : undefined
      }
      action={past || !lessons.length ? undefined : { label: 'Add times', icon: 'plus', onPress: () => setAdding(true) }}
    >
      {lessons.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {lessons.map((l, i) => {
            const b = l.booking;
            const first = b ? personName(db, b.ownerId).split(' ')[0] : '';
            const horse = db.horses.find((h) => h.id === b?.horseId);
            const over = !stillToCome(l);
            return (
              <ListItem
                key={l.id}
                last={i === lessons.length - 1}
                left={<TimeBlock lesson={l} />}
                title={b ? personName(db, b.ownerId) : over ? 'Not booked' : 'Free'}
                strong={!!b}
                subtitle={b ? [horse?.name, b.style, b.notes].filter(Boolean).join(' · ') : lessonStyles(l)}
                right={b?.invoiced ? <Pill tone="moss" label="Invoiced" /> : undefined}
                side={
                  <Row gap={space.xs}>
                    {!b && !over && (
                      <LinkText label="Book in" onPress={() => setBooking(l.id)} style={{ paddingHorizontal: space.sm }} />
                    )}
                    <MoreMenu
                      title={`${lessonLabel(l.time, l.minutes)}${b ? `, ${personName(db, b.ownerId)}` : ''}`}
                      label={`More for ${l.time}`}
                      items={
                        b
                          ? [
                              {
                                icon: 'message-circle',
                                label: `Message ${first}`,
                                onPress: () => router.push(`/thread/${b.ownerId}`),
                              },
                              horse && {
                                icon: 'heart',
                                label: `Go to ${horse.name}’s page`,
                                onPress: () => router.push(`/horse/${horse.id}`),
                              },
                              !over && { icon: 'x', label: 'Cancel this lesson', danger: true, onPress: () => cancel(l) },
                            ]
                          : [
                              !over && {
                                icon: 'user-plus',
                                label: 'Book someone in',
                                hint: 'If they’ve asked you in person',
                                onPress: () => setBooking(l.id),
                              },
                              {
                                icon: 'trash-2',
                                label: 'Take this time away',
                                danger: true,
                                onPress: () => takeAway([l], `${l.time} taken away`),
                              },
                            ]
                      }
                    />
                  </Row>
                }
              />
            );
          })}
        </Card>
      ) : (
        <Card>
          <Empty
            icon="user-check"
            text={past ? 'No lessons that day.' : `No lessons on ${weekdayName(date)} yet.`}
            action={past ? undefined : { label: 'Add lesson times', icon: 'plus', onPress: () => setAdding(true) }}
          />
        </Card>
      )}
      {lessons.length > 0 && !past && (
        <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
          <Button
            small
            variant="secondary"
            icon="repeat"
            label={`Repeat every ${weekdayName(date)}`}
            onPress={() => setRepeating(true)}
          />
          {free.length > 0 && (
            <Button
              small
              variant="ghost"
              label="Clear the free times"
              onPress={() => takeAway(free, `${plural(free.length, 'time')} taken away`)}
            />
          )}
        </Row>
      )}
    </Section>
  );

  const rest = (
    <>
      <Section title="Coming up" note={coming.length ? `${plural(coming.length, 'lesson')} booked.` : undefined}>
        {coming.length ? (
          <LongList
            items={coming}
            first={5}
            noun="lessons"
            row={(l, last) => (
              <ListItem
                last={last}
                title={[personName(db, l.booking!.ownerId), db.horses.find((h) => h.id === l.booking!.horseId)?.name]
                  .filter(Boolean)
                  .join(', ')}
                subtitle={`${relativeDay(l.date)}, ${lessonLabel(l.time, l.minutes)}`}
                onPress={() => setDate(l.date)}
              />
            )}
          />
        ) : (
          <Card>
            <Empty icon="user-check" text="Nobody’s booked yet. Owners are told whenever you add times." />
          </Card>
        )}
      </Section>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem
          last
          title="Prices and instructor"
          subtitle={`${lessonPriceList(db.yard)}, ${whereText(db)}`}
          onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Lessons' } })}
        />
      </Card>
    </>
  );

  return (
    <>
      <Screen roomy>
        <Tip screen="lessons" />
        <DayStrip value={date} onChange={setDate} marked={countByDay(db, () => true)} markLabel="lessons" />
        {roomy ? (
          <Row gap={32} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 3 }}>{day}</View>
            <View style={{ flex: 2 }}>{rest}</View>
          </Row>
        ) : (
          <>
            {day}
            {rest}
          </>
        )}
        <Spacer h={space.xl} />
      </Screen>
      {adding && <AddTimes date={date} onClose={() => setAdding(false)} />}
      {repeating && (
        <Repeat
          date={date}
          onClose={() => setRepeating(false)}
          onRepeat={(weeks) => {
            mutate((d) => repeatLessons(d, date, weeks));
            setRepeating(false);
            toast(`Added to the next ${plural(weeks, weekdayName(date))}. Owners have been told`);
          }}
        />
      )}
      {lesson && !lesson.booking && <BookSheet lesson={lesson} forYard onClose={() => setBooking(undefined)} />}
    </>
  );
}

function Repeat({ date, onClose, onRepeat }: { date: string; onClose: () => void; onRepeat: (weeks: number) => void }) {
  const [weeks, setWeeks] = useState(4);
  return (
    <Sheet
      onClose={onClose}
      title={`Repeat every ${weekdayName(date)}`}
      note={`Puts the same times up on the ${plural(weeks, weekdayName(date))} after this one, to ${formatDate(addDays(date, 7 * weeks))}. Anything already there stays as it is.`}
      footer={<Button icon="repeat" label={`Add to ${plural(weeks, weekdayName(date))}`} onPress={() => onRepeat(weeks)} />}
    >
      <FieldLabel>How many weeks?</FieldLabel>
      <Row>
        <Stepper label="Weeks" value={weeks} onChange={setWeeks} min={1} max={12} />
      </Row>
      <Spacer h={space.sm} />
    </Sheet>
  );
}

const PARTS = [
  { title: 'Morning', from: '00:00', to: '12:00' },
  { title: 'Afternoon', from: '12:00', to: '17:00' },
  { title: 'Evening', from: '17:00', to: '24:00' },
];

/** Puts up lesson times: how long, what for, and which times, all in one place. */
function AddTimes({ date, onClose }: { date: string; onClose: () => void }) {
  const { db, mutate } = useStore();
  const minutes = db.yard.lessonMinutes ?? 30;
  const [style, setStyle] = useState<'both' | LessonStyle>('both');
  const [picked, setPicked] = useState<string[]>([]);
  const [weekly, setWeekly] = useState(false);
  const [weeks, setWeeks] = useState(4);
  const times = freeTimes(db, date, minutes);
  const chosen = picked.filter((t) => times.includes(t));
  const n = chosen.length * (weekly ? weeks : 1);
  const day = weekdayName(date);
  const some = db.lessons.some((l) => l.date === date);

  const offer = () => {
    const go = () => {
      mutate(
        (d) =>
          void offerLessons(d, {
            date,
            times: chosen,
            minutes,
            styles: style === 'both' ? [...LESSON_STYLES] : [style],
            weeks: weekly ? weeks : 1,
          }),
      );
      onClose();
      toast(`${plural(chosen.length, 'lesson time')} added${weekly ? ` for ${plural(weeks, day)}` : ''}. Owners have been told`);
    };
    const taken = chosen.filter((t) => arenaTaken(db, date, t));
    if (!taken.length) return go();
    confirm(
      `The ${db.yard.lessonArena.toLowerCase()} is taken at ${taken.join(', ')} (${arenaTaken(db, date, taken[0])?.note ?? 'yard use'}). Offer lessons then anyway?`,
      go,
      'Offer them',
    );
  };

  return (
    <Sheet
      onClose={onClose}
      title="Add lesson times"
      note={dayTitle(date)}
      footer={
        <Button icon="check" label={n ? `Offer ${plural(n, 'lesson')}` : 'Pick some times'} onPress={offer} disabled={!n} />
      }
    >
      <FieldLabel>How long?</FieldLabel>
      <Segmented
        label="How long?"
        options={LESSON_LENGTHS.map((m) => ({ key: String(m), label: `${m} min` }))}
        value={String(minutes)}
        onChange={(v) =>
          mutate((d) => {
            d.yard.lessonMinutes = Number(v);
          })
        }
      />
      <Small style={{ marginTop: 6, marginBottom: space.lg }}>{money(lessonCost(db.yard, minutes))} each</Small>
      <FieldLabel>What for?</FieldLabel>
      <Segmented
        label="What for?"
        options={[
          { key: 'both', label: 'Either' },
          { key: 'Flat', label: 'Flat' },
          { key: 'Jumping', label: 'Jumping' },
        ]}
        value={style}
        onChange={setStyle}
        style={{ marginBottom: space.lg }}
      />
      {times.length === 0 && (
        <Empty icon="clock" text={some ? 'Every time that day already has a lesson.' : 'There are no times left that day.'} />
      )}
      {PARTS.map((p) => {
        const mine = times.filter((t) => t >= p.from && t < p.to);
        if (!mine.length) return null;
        const all = mine.every((t) => chosen.includes(t));
        return (
          <View key={p.title} style={{ marginBottom: space.lg }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
              <Strong>{p.title}</Strong>
              <LinkText
                label={all ? 'None' : 'All'}
                onPress={() => setPicked((c) => [...c.filter((t) => !mine.includes(t)), ...(all ? [] : mine)])}
              />
            </Row>
            <View style={ui.chipWrap}>
              {mine.map((t) => (
                <Chip
                  key={t}
                  role="checkbox"
                  label={arenaTaken(db, date, t) ? `${t} · arena taken` : t}
                  active={chosen.includes(t)}
                  onPress={() => setPicked((c) => (c.includes(t) ? c.filter((x) => x !== t) : [...c, t]))}
                />
              ))}
            </View>
          </View>
        );
      })}
      {some && times.length > 0 && (
        <Small style={{ marginBottom: space.lg }}>Times that already have a lesson aren’t shown.</Small>
      )}
      {times.length > 0 && (
        <>
          <Toggle label={`Every ${day}`} hint="Puts the same times up each week." value={weekly} onChange={setWeekly} />
          {weekly && (
            <Row gap={space.md} style={{ marginTop: space.sm }}>
              <Stepper label="Weeks" value={weeks} onChange={setWeeks} min={2} max={12} />
              <Small>weeks, to {formatDate(addDays(date, 7 * (weeks - 1)))}</Small>
            </Row>
          )}
        </>
      )}
    </Sheet>
  );
}

/** Flat or jumping, which horse, and anything to work on. The yard also says who it's for. */
function BookSheet({ lesson: l, forYard, onClose }: { lesson: Lesson; forYard?: boolean; onClose: () => void }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const owners = new Set(db.users.filter((u) => u.role === 'owner').map((u) => u.id));
  const horses = db.horses
    .filter((h) => (forYard ? owners.has(h.ownerId) : h.ownerId === me.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const [horseId, setHorseId] = useState<string | undefined>(forYard ? undefined : horses[0]?.id);
  const offered: LessonStyle[] = l.styles?.length ? l.styles : [...LESSON_STYLES];
  const [picked, setPicked] = useState<LessonStyle>();
  // One kind on offer is already chosen.
  const style = offered.length === 1 ? offered[0] : picked;
  const [notes, setNotes] = useState('');
  const horse = horses.find((h) => h.id === horseId);
  const ownerId = forYard ? horse?.ownerId : me.id;
  const first = ownerId ? personName(db, ownerId).split(' ')[0] : '';
  const labels = new Map(horses.map((h) => [`${h.name}, ${personName(db, h.ownerId)}`, h.id]));

  const book = () => {
    if (!style || !ownerId) return;
    mutate((d) => bookLesson(d, l.id, { ownerId, horseId, style, notes }, me.id));
    onClose();
    toast(forYard ? `Booked. ${first} has been told` : `Booked for ${lessonWhen(l)}`);
  };

  return (
    <Sheet
      onClose={onClose}
      title={lessonWhen(l)}
      note={`${l.minutes ?? 30} minutes ${whereText(db)}, ${money(lessonCost(db.yard, l.minutes))}. ${forYard ? 'It goes on their next invoice.' : 'It goes on your next invoice.'}`}
      footer={
        <Button
          icon="check"
          label={
            forYard && !horse
              ? 'Choose who it’s for'
              : !style
                ? 'Choose flat or jumping'
                : forYard
                  ? `Book ${first} in`
                  : 'Book it'
          }
          onPress={book}
          disabled={!style || !ownerId}
        />
      }
    >
      {forYard && (
        <Select
          label="Who’s it for?"
          placeholder="Choose a horse"
          options={[...labels.keys()]}
          value={horse && `${horse.name}, ${personName(db, horse.ownerId)}`}
          onChange={(v) => setHorseId(labels.get(v))}
        />
      )}
      {!forYard && <HorsePicker horses={horses} value={horseId} onChange={setHorseId} />}
      {offered.length > 1 && <Chips label="Flat or jumping?" options={offered} value={picked} onChange={setPicked} />}
      <Field
        label="Anything to work on?"
        optional
        multiline
        value={notes}
        onChangeText={setNotes}
        placeholder="e.g. Canter transitions, jumping a course"
      />
    </Sheet>
  );
}

/* ---------------- Horse owner: pick a free time and book it ---------------- */

function OwnerLessons() {
  const params = useLocalSearchParams<{ date?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const open = (l: Lesson) => !l.booking && stillToCome(l);
  const free = countByDay(db, open);
  const nextFree = Object.keys(free).sort()[0] as string | undefined;
  const [date, setDate] = useState(params.date && params.date >= today() ? params.date : (nextFree ?? today()));
  const [chosen, setChosen] = useState<string>();
  const onDay = db.lessons.filter((l) => l.date === date && open(l)).sort(byTime);
  const taken = db.lessons.filter((l) => l.date === date && l.booking && l.booking.ownerId !== me.id && stillToCome(l)).length;
  const mine = db.lessons.filter((l) => l.booking?.ownerId === me.id && stillToCome(l)).sort(byTime);
  const lesson = db.lessons.find((l) => l.id === chosen);
  // The next free day after this one, or the first there is.
  const another = Object.keys(free)
    .sort()
    .find((d) => d > date);

  const cancel = (l: Lesson) =>
    confirm(
      `Cancel your lesson on ${lessonWhen(l)}?`,
      () => {
        mutate((d) => cancelLesson(d, l.id, me.id));
        toast('Cancelled. The yard has been told');
      },
      'Cancel lesson',
    );

  return (
    <>
      <Screen>
        <Tip screen="lessons" />
        {mine.length > 0 && (
          <Section title={mine.length === 1 ? 'Your lesson' : 'Your lessons'}>
            <Card style={{ paddingVertical: 4 }}>
              {mine.map((l, i) => (
                <ListItem
                  key={l.id}
                  last={i === mine.length - 1}
                  title={`${relativeDay(l.date)}, ${lessonLabel(l.time, l.minutes)}`}
                  strong
                  subtitle={[l.booking!.style, db.horses.find((h) => h.id === l.booking!.horseId)?.name, l.booking!.notes]
                    .filter(Boolean)
                    .join(' · ')}
                  side={<LinkText label="Cancel" onPress={() => cancel(l)} style={{ paddingLeft: space.md }} />}
                />
              ))}
            </Card>
          </Section>
        )}

        {!nextFree && !onDay.length ? (
          <Card>
            <Empty
              icon="user-check"
              title="No free lessons just now"
              text="You’ll be told as soon as the yard adds more times."
              action={{ label: 'Ask the yard', icon: 'message-circle', onPress: () => router.push(`/thread/${me.id}`) }}
            />
          </Card>
        ) : (
          <>
            <DayStrip value={date} onChange={setDate} marked={free} />
            <Section
              title={dayTitle(date)}
              note={onDay.length ? `Lessons are ${whereText(db)}, and go on your next invoice.` : undefined}
            >
              {onDay.length ? (
                <Card style={{ paddingVertical: 4 }}>
                  {onDay.map((l, i) => (
                    <ListItem
                      key={l.id}
                      last={i === onDay.length - 1}
                      left={<TimeBlock lesson={l} />}
                      title={lessonStyles(l)}
                      subtitle={money(lessonCost(db.yard, l.minutes))}
                      side={<Button small variant="secondary" label="Book" onPress={() => setChosen(l.id)} />}
                    />
                  ))}
                </Card>
              ) : (
                <Card>
                  <Empty
                    icon="calendar"
                    text={`Nothing free on ${weekdayName(date)}.`}
                    action={
                      another || nextFree
                        ? {
                            label: `See ${formatDate((another ?? nextFree)!)}`,
                            icon: 'arrow-right',
                            onPress: () => setDate((another ?? nextFree)!),
                          }
                        : undefined
                    }
                  />
                </Card>
              )}
              {taken > 0 && onDay.length > 0 && (
                <Small style={{ marginTop: space.sm }}>{taken === 1 ? '1 more is' : `${taken} more are`} already booked.</Small>
              )}
            </Section>
          </>
        )}
        <Spacer h={space.lg} />
      </Screen>
      {lesson && !lesson.booking && <BookSheet lesson={lesson} onClose={() => setChosen(undefined)} />}
    </>
  );
}

export default only(['yard', 'owner'], Lessons, 'lessons');
