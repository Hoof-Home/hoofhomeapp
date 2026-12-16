import { Tip } from '@/components/help';
import { router } from 'expo-router';

import { ClosingBanner, NoticeBanner } from '@/components/YardData';
import { canRequestServices } from '@/data/closing';
import { BalanceCard, BrandHeader, HorseCard, NoticeTicker, UpcomingList, agendaFor, greeting } from '@/components/shared';
import { Button, Card, ListItem, Pill, Row, Screen, Section, Small, Spacer } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { balance, careLabel, relativeDay, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { Text } from 'react-native';
import { gapsText, setupGaps } from '@/data/setup';
import { requestStatusForOwner } from '@/data/requests';
import { on } from '@/data/features';
import { Arranged } from '@/components/Arranged';

export default function OwnerHome() {
  const { db } = useStore();
  const me = useMe();
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const requests = db.careRequests
    .filter((r) => r.ownerId === me.id && r.date >= today())
    .sort((a, b) => (a.date + a.at < b.date + b.at ? -1 : 1));
  const items = agendaFor(db, { horseIds: horses.map((h) => h.id), ownerId: me.id });
  // New owners: what's left of setting up, until it's done.
  const gaps = me.setupDue ? setupGaps(db, me) : [];

  return (
    <Screen edges={['top']}>
      <Tip screen="home" />
      <BrandHeader
        greeting={greeting(me.name)}
        subtitle={`${db.yard.name} · ${horses.length} ${horses.length === 1 ? 'horse' : 'horses'}`}
        onAvatar={() => router.push('/profile')}
        bell={{
          count: db.notifications.filter((n) => n.userId === me.id && !n.read).length,
          onPress: () => router.push('/notifications'),
        }}
      />

      <ClosingBanner />
      <NoticeBanner />
      {on(db, 'noticeboard') && <NoticeTicker db={db} />}

      {gaps.length > 0 && (
        <Card tone="saddle" onPress={() => router.push('/setup/horse')} style={{ marginBottom: space.lg }}>
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.saddle }}>
            {horses.length ? `Finish setting up ${gaps.find((g) => g.horseId)?.label ?? 'your details'}` : 'Add your horse'}
          </Text>
          <Small style={{ marginTop: 2 }}>{gapsText(gaps)}</Small>
          <Spacer h={space.sm} />
          <Button
            small
            icon="arrow-right"
            label={horses.length ? 'Carry on' : 'Set up your horse'}
            onPress={() => router.push('/setup/horse')}
          />
        </Card>
      )}

      <Arranged
        screen="home"
        sections={[
          {
            key: 'actions',
            title: 'Quick actions',
            node: (
              <Row style={{ flexWrap: 'wrap', marginBottom: space.xl }}>
                {on(db, 'lessons') && (
                  <Button small icon="user-check" label="Book a lesson" onPress={() => router.push('/lessons')} />
                )}
                {on(db, 'requests') && (
                  <Button
                    small
                    variant="secondary"
                    icon="home"
                    label="Tell the yard"
                    onPress={() => router.push('/care-request')}
                  />
                )}
                {on(db, 'messages') && (
                  <Button
                    small
                    variant="secondary"
                    icon="message-circle"
                    label="Message yard"
                    onPress={() => router.push(`/thread/${me.id}`)}
                  />
                )}
                {on(db, 'services') && canRequestServices(me) && (
                  <Button
                    small
                    variant="secondary"
                    icon="plus"
                    label="Request a service"
                    onPress={() => router.push('/service-request')}
                  />
                )}
              </Row>
            ),
          },
          {
            key: 'horses',
            title: 'Your horses',
            node: (
              <Section title="Your horses" action={{ label: 'Add a horse', onPress: () => router.push('/setup/horse?fresh=1') }}>
                {horses.map((h) => (
                  <HorseCard key={h.id} horse={h} db={db} />
                ))}
              </Section>
            ),
          },
          {
            key: 'requests',
            title: 'Your requests',
            node:
              on(db, 'requests') && requests.length > 0 ? (
                <Section title="Your requests" action={{ label: 'New', onPress: () => router.push('/care-request') }}>
                  <Card style={{ paddingVertical: 0 }}>
                    {requests.map((r, i) => (
                      <ListItem
                        key={r.id}
                        last={i === requests.length - 1}
                        title={`${db.horses.find((h) => h.id === r.horseId)?.name ?? ''} · ${relativeDay(r.date)}`}
                        subtitle={careLabel(r)}
                        right={
                          <Pill
                            tone={
                              r.status === 'Done'
                                ? 'moss'
                                : r.status === 'Not done' || r.status === 'Cancelled'
                                  ? 'rose'
                                  : 'saddle'
                            }
                            label={requestStatusForOwner(r.status)}
                          />
                        }
                      />
                    ))}
                  </Card>
                </Section>
              ) : null,
          },
          {
            key: 'week',
            title: 'This week',
            node: (
              <Section title="This week" action={{ label: 'Open diary', onPress: () => router.push('/owner/diary') }}>
                <UpcomingList items={items} />
              </Section>
            ),
          },
          {
            key: 'account',
            title: 'Your account',
            node: on(db, 'billing') ? (
              <Section title="Your account">
                <BalanceCard
                  amount={balance(db, me.id)}
                  label={`With ${db.yard.name}`}
                  onPress={() => router.push('/owner/account')}
                />
              </Section>
            ) : null,
          },
        ]}
      />
    </Screen>
  );
}
