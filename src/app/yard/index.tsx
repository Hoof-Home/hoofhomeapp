import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { Arranged } from '@/components/Arranged';
import { AttentionList, attentionFor, waitingCards } from '@/components/attention';
import { GettingStarted } from '@/components/GettingStarted';
import { Hall } from '@/components/Hall';
import { Tip } from '@/components/help';
import { HomeScreenOffer } from '@/components/HomeScreen';
import { MenuList, type MenuItem } from '@/components/MoreMenu';
import {
  AgendaList,
  HorseRow,
  LatestNotice,
  UpcomingList,
  agendaFor,
  capital,
  hello,
  inWords,
  type AgendaItem,
} from '@/components/shared';
import { Sheet } from '@/components/Sheet';
import { Card, Empty, HorseAvatar, ListItem, Pill, Screen, Section, Tiles } from '@/components/ui';
import { usePageTitle } from '@/components/usePageTitle';
import { ClosingBanner } from '@/components/YardData';
import { on } from '@/data/features';
import { requestsOn } from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import { addDays, dayInFull, formatDate, today } from '@/data/util';

/** How many horses' (or payments') worth of what's waiting to show before "See all". */
const FIRST = 3;

/** Today, for the yard owner and for yard staff. Staff don't see money or vaccinations. */
export default function YardToday() {
  const { db } = useStore();
  const me = useMe();
  usePageTitle('Today');
  const staff = me.role === 'staff';
  const t = today();
  const waiting = attentionFor(db, me.role).count;
  const items = agendaFor(db, { yardView: staff ? 'staff' : 'yard' });
  const diary = items.filter((i) => i.date === t && !i.group);

  // Horses to keep an eye on: under vet care, or with a booster due in the next month.
  const vetCare = db.horses.filter((h) => h.underVetCare);
  const boosters =
    staff || !on(db, 'vaccineReminders')
      ? []
      : db.horses
          .flatMap((h) =>
            h.vaccinations
              .filter((v) => v.nextDue && v.nextDue >= t && v.nextDue <= addDays(t, 30))
              .map((v) => ({ horse: h, v })),
          )
          .sort((a, b) => a.v.nextDue!.localeCompare(b.v.nextDue!));

  return (
    <Screen edges={['top']} roomy hall={<TodayHall waiting={waiting} diary={diary} />}>
      <Tip screen="home" />
      <ClosingBanner />
      {me.role === 'yard' && <GettingStarted />}
      {on(db, 'noticeboard') && <LatestNotice db={db} />}
      {db.yard.setupDone !== false && <HomeScreenOffer />}

      <Arranged
        screen="home"
        sections={[
          {
            key: 'attention',
            title: 'Waiting for you',
            node:
              waiting > 0 ? (
                <Section
                  title="Waiting for you"
                  action={
                    waitingCards(db, me.role) > FIRST
                      ? { label: `See all ${waiting}`, onPress: () => router.push('/attention') }
                      : undefined
                  }
                >
                  <AttentionList first={FIRST} />
                </Section>
              ) : null,
          },
          {
            key: 'today',
            title: 'In the diary today',
            place: 'side',
            node:
              diary.length > 0 ? (
                <Section title="In the diary today" action={{ label: 'Open diary', onPress: () => router.push('/yard/diary') }}>
                  <AgendaList items={diary} />
                </Section>
              ) : null,
          },
          {
            key: 'vetcare',
            title: 'Keep an eye on',
            place: 'side',
            node:
              vetCare.length + boosters.length > 0 ? (
                <Section
                  title="Keep an eye on"
                  note={boosters.length ? 'Owners are reminded about boosters for you.' : undefined}
                >
                  <Card list>
                    {vetCare.map((h, i) => (
                      <HorseRow key={h.id} horse={h} db={db} last={i + 1 === vetCare.length + boosters.length} vetCare />
                    ))}
                    {boosters.map(({ horse, v }, i) => (
                      <ListItem
                        key={`${horse.id}-${v.id}`}
                        last={i + 1 === boosters.length}
                        title={horse.name}
                        subtitle={`${v.type} booster due ${formatDate(v.nextDue!)}`}
                        left={<HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={52} />}
                        right={<Pill tone="saddle" label="Due soon" />}
                        onPress={() => router.push(`/horse/${horse.id}`)}
                      />
                    ))}
                  </Card>
                </Section>
              ) : null,
          },
          {
            key: 'upcoming',
            title: 'The week ahead',
            node: (
              <Section title="The week ahead" action={{ label: 'Open diary', onPress: () => router.push('/yard/diary') }}>
                {db.horses.length || items.length ? (
                  <UpcomingList items={items} from={addDays(t, 1)} days={6} />
                ) : (
                  <Empty
                    icon="calendar"
                    text="Farrier days, lessons, clinics and vet visits will show here as they’re booked."
                    action={
                      !staff && on(db, 'events')
                        ? { label: 'Add an event', icon: 'plus', onPress: () => router.push('/event/edit') }
                        : undefined
                    }
                  />
                )}
              </Section>
            ),
          },
        ]}
      />
    </Screen>
  );
}

/** The greeting, what needs them, and the few things they do most often. Everything else is a tap away under More. */
function TodayHall({ waiting, diary }: { waiting: number; diary: AgendaItem[] }) {
  const { db } = useStore();
  const me = useMe();
  const [open, setOpen] = useState(false);
  const staff = me.role === 'staff';
  const t = today();
  const clock = new Date().toTimeString().slice(0, 5);
  const next = diary.find((i) => !i.time || i.time >= clock);
  const note =
    db.yard.setupDone === false
      ? 'Let’s get your yard ready. It only takes a few minutes.'
      : [
          waiting
            ? `${capital(inWords(waiting))} ${waiting === 1 ? 'thing needs' : 'things need'} you.`
            : 'All is well. Nothing needs you right now.',
          next && `Next in the diary: ${next.title}${next.time ? ` at ${next.time.split('–')[0]}` : ''}.`,
        ]
          .filter(Boolean)
          .join(' ');

  const requests = on(db, 'requests') || on(db, 'services');
  const requestsLeft = requestsOn(db, t).filter((i) => !i.done && !i.notDone).length;
  const more = [
    requests && {
      icon: 'check-square',
      label: 'Requests',
      hint: 'Each day’s, to tick off',
      onPress: () => router.push('/requests'),
    },
    on(db, 'lessons') && { icon: 'lesson', label: 'Lessons', onPress: () => router.push('/lessons') },
    on(db, 'events') && { icon: 'calendar', label: 'Add an event', onPress: () => router.push('/event/edit') },
    on(db, 'billing') && { icon: 'file-plus', label: 'New invoice', onPress: () => router.push('/invoice/new') },
    { icon: 'bar-chart-2', label: 'Reports', hint: 'How the yard is doing', onPress: () => router.push('/reports') },
    { icon: 'tag', label: 'Prices', hint: 'What you charge for livery and extras', onPress: () => router.push('/pricing') },
    { icon: 'sliders', label: 'Features', hint: 'Turn parts of the app on or off', onPress: () => router.push('/features') },
  ].filter(Boolean) as MenuItem[];

  return (
    <Hall hello={hello()} name={me.name.split(' ')[0]} eyebrow={`${db.yard.name} · ${dayInFull(t)}`} note={note}>
      <Tiles
        dark
        items={[
          on(db, 'services') &&
            db.horses.length > 0 && { icon: 'extras', label: 'Log an extra', onPress: () => router.push('/log-extra') },
          staff &&
            requests && {
              icon: 'check-square',
              label: 'Requests',
              badge: requestsLeft,
              onPress: () => router.push('/requests'),
            },
          !staff && on(db, 'messages') && { icon: 'send', label: 'Message all', onPress: () => router.push('/broadcast') },
          on(db, 'noticeboard') && { icon: 'megaphone', label: 'Post a notice', onPress: () => router.push('/notice') },
          !staff && { icon: 'more-horizontal', label: 'More', onPress: () => setOpen(true) },
        ]}
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title="What would you like to do?" maxWidth={420}>
        <MenuList
          items={more}
          onChoose={(m) => {
            setOpen(false);
            // An iPhone won't open one pop-up while another is still closing.
            setTimeout(m.onPress, Platform.OS === 'ios' ? 350 : 0);
          }}
        />
      </Sheet>
    </Hall>
  );
}
