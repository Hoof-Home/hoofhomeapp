import { router } from 'expo-router';
import { View } from 'react-native';

import { Arranged } from '@/components/Arranged';
import { Hall } from '@/components/Hall';
import { Tip } from '@/components/help';
import { HomeScreenOffer } from '@/components/HomeScreen';
import { NoticeBanner } from '@/components/RemovalNotice';
import {
  type AgendaItem,
  HorsePortraits,
  LatestNotice,
  UpcomingList,
  agendaFor,
  hello,
  near,
  requestStatus,
  together,
} from '@/components/shared';
import {
  Button,
  Card,
  Empty,
  Figure,
  IconBadge,
  ListItem,
  Notice,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Tiles,
} from '@/components/ui';
import { usePageTitle } from '@/components/usePageTitle';
import { ClosingBanner } from '@/components/YardData';
import { canAskForExtras } from '@/data/closing';
import { on } from '@/data/features';
import { gapsText, setupGaps } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import type { Horse } from '@/data/types';
import { addDays, careLabel, dayInFull, formatDate, invoiceOutstanding, money, relativeDay, today, withQty } from '@/data/util';
import { colors, space } from '@/theme';

/** Home, for a horse owner: anything that needs them, then their horses, what they've asked for and their week. */
export default function OwnerHome() {
  const { db } = useStore();
  const me = useMe();
  usePageTitle('Home');
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const horseName = (id: string) => db.horses.find((h) => h.id === id)?.name ?? '';
  const t = today();
  // What they've asked for from today on, care and extras together, soonest first.
  const requests = [
    ...(on(db, 'requests') ? db.careRequests : []).map((r) => ({ ...r, what: careLabel(r), service: false })),
    ...(on(db, 'services') ? db.serviceRequests : []).map((r) => ({
      ...r,
      what: withQty(db.services.find((s) => s.id === r.serviceId)?.name ?? 'Extra service', r.quantity),
      service: true,
    })),
  ]
    .filter((r) => r.ownerId === me.id && r.date >= t)
    .sort((a, b) => a.date.localeCompare(b.date));
  const items = agendaFor(db, { horseIds: horses.map((h) => h.id), ownerId: me.id });
  // New owners: what's left of setting up, until it's done.
  const gaps = me.setupDue ? setupGaps(db, me) : [];
  // The invoice to pay next, unless they've said it's paid.
  const due = on(db, 'billing')
    ? db.invoices
        .filter((i) => i.ownerId === me.id && i.status === 'Sent' && !i.paidClaim && invoiceOutstanding(db, i) > 0.005)
        .sort((a, b) => a.due.localeCompare(b.due))[0]
    : undefined;
  const late = !!due && due.due < t;
  const toPay = due && money(invoiceOutstanding(db, due));

  return (
    <Screen edges={['top']} roomy hall={<HomeHall horses={horses} items={items} />}>
      <Tip screen="home" />
      <ClosingBanner />
      <NoticeBanner />

      {gaps.length > 0 && (
        <Notice
          icon="clipboard"
          title={horses.length ? `Finish setting up ${gaps.find((g) => g.horseId)?.label ?? 'your details'}` : 'Add your horse'}
          text={
            horses.length
              ? `Still to add: ${gapsText(gaps)}`
              : `Tell ${db.yard.name} what they need to know. It takes a few minutes.`
          }
          action={horses.length ? 'Carry on' : 'Get started'}
          onPress={() => router.push('/setup/horse')}
        />
      )}
      {due && (
        <Card
          tone={late ? 'rose' : 'paper'}
          onPress={() => router.push(`/invoice/${due.id}`)}
          style={{ marginBottom: 28, paddingLeft: 18 }}
        >
          <Row gap={space.lg}>
            <View style={{ flex: 1 }}>
              <Small style={late && { color: colors.rose }}>{late ? 'Overdue' : 'To pay'}</Small>
              <Figure size={30} color={late ? colors.rose : colors.forest}>
                {toPay}
              </Figure>
              <Small>
                {due.number} · {late ? 'was due' : 'due'} {relativeDay(due.due) === 'Today' ? 'today' : formatDate(due.due)}
              </Small>
            </View>
            <Button label="Pay" onPress={() => router.push(`/invoice/${due.id}`)} />
          </Row>
        </Card>
      )}
      {on(db, 'noticeboard') && <LatestNotice db={db} />}
      {!gaps.length && <HomeScreenOffer />}

      <Arranged
        screen="home"
        sections={[
          {
            key: 'horses',
            title: 'Your horses',
            node: (
              <Section
                title={horses.length === 1 ? 'Your horse' : 'Your horses'}
                action={horses.length ? { label: 'Add another', onPress: () => router.push('/setup/horse?fresh=1') } : undefined}
              >
                {horses.length ? (
                  <View style={{ paddingTop: space.sm }}>
                    <HorsePortraits horses={horses} db={db} />
                  </View>
                ) : (
                  <Empty
                    icon="horse"
                    text="Their feeds, rugs, vaccinations and visits all live here, for you and the yard."
                    action={{ label: 'Add your horse', icon: 'plus', onPress: () => router.push('/setup/horse?fresh=1') }}
                  />
                )}
              </Section>
            ),
          },
          {
            key: 'requests',
            title: 'What you’ve asked for',
            place: 'side',
            node:
              requests.length > 0 ? (
                <Section title="What you’ve asked for">
                  <Card list>
                    {requests.map((r, i) => (
                      <ListItem
                        key={r.id}
                        last={i === requests.length - 1}
                        title={r.what}
                        subtitle={`${horseName(r.horseId)} · ${relativeDay(r.date)}`}
                        left={<IconBadge name={r.service ? 'extras' : 'service-bell'} size={40} />}
                        right={<Pill {...requestStatus(r.status, true)} />}
                        onPress={() => router.push({ pathname: '/request', params: { id: r.id } })}
                      />
                    ))}
                  </Card>
                </Section>
              ) : null,
          },
          {
            key: 'week',
            title: 'This week',
            place: 'side',
            node: (
              <Section title="This week" action={{ label: 'Open diary', onPress: () => router.push('/owner/diary') }}>
                <UpcomingList items={items} />
              </Section>
            ),
          },
        ]}
      />
    </Screen>
  );
}

/** The greeting, how their horses are, and the few things they come here to do. */
function HomeHall({ horses, items }: { horses: Horse[]; items: AgendaItem[] }) {
  const { db } = useStore();
  const me = useMe();
  const t = today();
  const names = together(horses.map((h) => h.name));
  const poorly = horses.filter((h) => h.underVetCare);
  // The next visit, lesson or event in the coming days, but not when an arena is shut.
  const next = items.find((i) => !i.group && !i.id.startsWith('b-') && i.date >= t && i.date <= addDays(t, 6));
  const note = !horses.length
    ? 'Welcome. Add your horse and the yard will have everything it needs.'
    : [
        poorly.length
          ? `${together(poorly.map((h) => h.name))} ${poorly.length === 1 ? 'is' : 'are'} under vet care.`
          : `All is well with ${names}.`,
        next && `Next: ${next.title} ${near(next.date)}${next.time ? ` at ${next.time.split('–')[0]}` : ''}.`,
      ]
        .filter(Boolean)
        .join(' ');
  return (
    <Hall hello={hello()} name={me.name.split(' ')[0]} eyebrow={`${db.yard.name} · ${dayInFull(t)}`} note={note}>
      <Tiles
        dark
        items={[
          horses.length > 0 &&
            (on(db, 'requests') || (on(db, 'services') && canAskForExtras(me))) && {
              icon: 'service-bell',
              label: 'Ask the yard',
              onPress: () => router.push('/ask'),
            },
          on(db, 'messages') && {
            icon: 'message-circle',
            label: 'Message',
            onPress: () => router.push(`/thread/${me.id}`),
          },
          on(db, 'lessons') && { icon: 'lesson', label: 'Book a lesson', onPress: () => router.push('/lessons') },
        ]}
      />
    </Hall>
  );
}
