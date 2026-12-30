import { router } from 'expo-router';
import { View } from 'react-native';

import { Arranged } from '@/components/Arranged';
import { attentionFor, attentionSummary } from '@/components/attention';
import { GettingStarted } from '@/components/GettingStarted';
import { Tip } from '@/components/help';
import { HomeScreenOffer } from '@/components/HomeScreen';
import { BrandHeader, HorseRow, NoticeTicker, Stat, UpcomingList, agendaFor, greeting } from '@/components/shared';
import {
  Button,
  Card,
  Empty,
  Figure,
  Icon,
  IconBadge,
  ListItem,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Strong,
  Tiles,
} from '@/components/ui';
import { usePageTitle } from '@/components/usePageTitle';
import { ClosingBanner } from '@/components/YardData';
import { on } from '@/data/features';
import { requestsOn } from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import { addDays, formatDate, today } from '@/data/util';
import { colors, space } from '@/theme';

/** Today, for the yard owner and for yard staff. Staff don't see money or vaccinations. */
export default function YardToday() {
  const { db } = useStore();
  const me = useMe();
  usePageTitle('Today');
  const staff = me.role === 'staff';
  const t = today();
  const vetCare = db.horses.filter((h) => h.underVetCare);
  const vacc = !staff && on(db, 'vaccineReminders');
  const dueSoon = !vacc
    ? []
    : db.horses
        .flatMap((h) =>
          h.vaccinations.filter((v) => v.nextDue && v.nextDue >= t && v.nextDue <= addDays(t, 30)).map((v) => ({ horse: h, v })),
        )
        .sort((a, b) => a.v.nextDue!.localeCompare(b.v.nextDue!));
  const items = agendaFor(db, { yardView: staff ? 'staff' : 'yard' });
  const attention = attentionFor(db, me.role).count;
  const requestsLeft = requestsOn(db, t).filter((i) => !i.done && !i.notDone).length;

  return (
    <Screen edges={['top']} roomy>
      <Tip screen="home" />
      <BrandHeader greeting={greeting(me.name)} subtitle={`${db.yard.name} · ${formatDate(t)}`} />

      <ClosingBanner />
      {on(db, 'noticeboard') && <NoticeTicker db={db} />}
      {me.role === 'yard' && <GettingStarted />}
      {db.yard.setupDone !== false && <HomeScreenOffer />}

      <Arranged
        screen="home"
        sections={[
          {
            key: 'stats',
            title: 'Numbers',
            place: 'top',
            node: (
              <Row style={{ marginBottom: space.lg, alignItems: 'stretch' }} gap={10}>
                <Stat value={db.horses.length} label="Horses" icon="heart" onPress={() => router.push('/yard/horses')} />
                <Stat
                  value={vetCare.length}
                  label="Vet care"
                  icon="plus-circle"
                  alert={vetCare.length > 0}
                  onPress={() =>
                    vetCare.length === 1
                      ? router.push({ pathname: '/horse/[id]', params: { id: vetCare[0].id } })
                      : router.navigate({ pathname: '/yard/horses', params: { filter: 'vet', at: String(Date.now()) } })
                  }
                />
                <Stat
                  value={attention}
                  label="To do"
                  icon="check-square"
                  alert={attention > 0}
                  onPress={() => router.push('/attention?by=day')}
                />
              </Row>
            ),
          },
          {
            key: 'attention',
            title: 'Needs attention',
            place: 'side',
            node: (
              <Card
                onPress={() => router.push('/attention')}
                tone={attention > 0 ? 'rose' : 'moss'}
                label={`Needs attention: ${attention}. ${attentionSummary(db, me.role)}`}
                style={{ marginBottom: space.xl, paddingVertical: 14 }}
              >
                <Row gap={space.md}>
                  <Icon
                    name={attention > 0 ? 'alert-circle' : 'check-circle'}
                    size={22}
                    color={attention > 0 ? colors.rose : colors.forest}
                  />
                  <View style={{ flex: 1 }}>
                    <Strong>Needs attention</Strong>
                    <Small>{attention > 0 ? attentionSummary(db, me.role) : 'All clear'}</Small>
                  </View>
                  <Figure size={30} color={attention > 0 ? colors.rose : colors.forest}>
                    {attention}
                  </Figure>
                  <Icon name="chevron-right" color={attention > 0 ? colors.rose : colors.forest} />
                </Row>
              </Card>
            ),
          },
          {
            key: 'actions',
            title: 'Quick actions',
            place: 'side',
            node: (
              <View style={{ marginBottom: 28 }}>
                {on(db, 'services') && db.horses.length > 0 && (
                  <Button
                    icon="plus"
                    label="Log an extra"
                    onPress={() => router.push('/log-extra')}
                    style={{ marginBottom: space.md }}
                  />
                )}
                <Tiles
                  items={[
                    (on(db, 'requests') || on(db, 'services')) && {
                      icon: 'check-square',
                      label: 'Requests',
                      badge: requestsLeft,
                      onPress: () => router.push('/requests'),
                    },
                    !staff &&
                      on(db, 'messages') && { icon: 'send', label: 'Message all', onPress: () => router.push('/broadcast') },
                    on(db, 'noticeboard') && { icon: 'clipboard', label: 'Post update', onPress: () => router.push('/notice') },
                    !staff &&
                      on(db, 'lessons') && { icon: 'user-check', label: 'Lessons', onPress: () => router.push('/lessons') },
                    !staff &&
                      on(db, 'events') && { icon: 'calendar', label: 'Add event', onPress: () => router.push('/event/edit') },
                    !staff &&
                      on(db, 'billing') && {
                        icon: 'file-plus',
                        label: 'New invoice',
                        onPress: () => router.push('/invoice/new'),
                      },
                    !staff && { icon: 'bar-chart-2', label: 'Reports', onPress: () => router.push('/reports') },
                    !staff && { icon: 'tag', label: 'Pricing', onPress: () => router.push('/pricing') },
                    !staff && { icon: 'sliders', label: 'Features', onPress: () => router.push('/features') },
                  ]}
                />
              </View>
            ),
          },
          {
            key: 'vetcare',
            title: 'Under vet care',
            node:
              vetCare.length > 0 ? (
                <Section title="Under vet care">
                  <Card style={{ paddingVertical: 4 }}>
                    {vetCare.map((h, i) => (
                      <HorseRow key={h.id} horse={h} db={db} last={i === vetCare.length - 1} vetCare />
                    ))}
                  </Card>
                </Section>
              ) : null,
          },
          {
            key: 'vaccinations',
            title: 'Vaccinations due soon',
            node:
              dueSoon.length > 0 ? (
                <Section title="Vaccinations due soon" note="Owners are reminded for you.">
                  <Card style={{ paddingVertical: 4 }}>
                    {dueSoon.map(({ horse, v }, i) => (
                      <ListItem
                        key={`${horse.id}-${v.id}`}
                        last={i === dueSoon.length - 1}
                        title={`${horse.name} · ${v.type}`}
                        subtitle={`Booster due ${formatDate(v.nextDue!, { year: true })}`}
                        left={<IconBadge name="shield" tone="saddle" size={38} />}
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
            title: 'Coming up',
            node: (
              <Section title="Coming up" action={{ label: 'Open diary', onPress: () => router.push('/yard/diary') }}>
                {db.horses.length || items.length ? (
                  <UpcomingList items={items} days={7} />
                ) : (
                  <Card>
                    <Empty
                      icon="calendar"
                      text="Farrier days, lessons, clinics and vet visits will show here as they’re booked."
                      action={
                        !staff && on(db, 'events')
                          ? { label: 'Add an event', icon: 'plus', onPress: () => router.push('/event/edit') }
                          : undefined
                      }
                    />
                  </Card>
                )}
              </Section>
            ),
          },
        ]}
      />
    </Screen>
  );
}
