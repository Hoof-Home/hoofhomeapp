import { router } from 'expo-router';
import { View } from 'react-native';

import { Arranged } from '@/components/Arranged';
import { Tip } from '@/components/help';
import { HomeScreenOffer } from '@/components/HomeScreen';
import {
  BalanceCard,
  BrandHeader,
  HorseCard,
  NoticeTicker,
  UpcomingList,
  agendaFor,
  greeting,
  requestStatus,
} from '@/components/shared';
import { Card, Empty, IconBadge, ListItem, Notice, Pill, Screen, Section, Tiles } from '@/components/ui';
import { usePageTitle } from '@/components/usePageTitle';
import { NoticeBanner } from '@/components/RemovalNotice';
import { ClosingBanner } from '@/components/YardData';
import { canAskForExtras } from '@/data/closing';
import { on } from '@/data/features';
import { gapsText, setupGaps } from '@/data/setup';
import { useMe, useStore } from '@/data/store';
import { balance, careLabel, formatDate, invoiceOutstanding, money, relativeDay, today, withQty } from '@/data/util';

/** Home, for a horse owner: anything that needs them, then their horses, requests, week and account. */
export default function OwnerHome() {
  const { db } = useStore();
  const me = useMe();
  usePageTitle('Home');
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const horseName = (id: string) => db.horses.find((h) => h.id === id)?.name ?? '';
  const t = today();
  // What they've asked for from today on, care and extra services together, soonest first.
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

  return (
    <Screen edges={['top']} roomy>
      <Tip screen="home" />
      <BrandHeader
        greeting={greeting(me.name)}
        subtitle={`${db.yard.name} · ${horses.length} ${horses.length === 1 ? 'horse' : 'horses'}`}
      />

      <ClosingBanner />
      <NoticeBanner />
      {on(db, 'noticeboard') && <NoticeTicker db={db} />}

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
      {!gaps.length && <HomeScreenOffer />}
      {due && (
        <Notice
          icon="credit-card"
          tone={late ? 'rose' : 'saddle'}
          title={`${money(invoiceOutstanding(db, due))} ${late ? 'overdue' : 'to pay'}`}
          text={`${due.number} · ${late ? 'was due' : 'due'} ${relativeDay(due.due) === 'Today' ? 'today' : formatDate(due.due)}`}
          onPress={() => router.push(`/invoice/${due.id}`)}
        />
      )}

      <Arranged
        screen="home"
        sections={[
          {
            key: 'actions',
            title: 'Quick actions',
            place: 'side',
            node: (
              <View style={{ marginBottom: 28 }}>
                <Tiles
                  items={[
                    on(db, 'requests') && { icon: 'home', label: 'Tell the yard', onPress: () => router.push('/care-request') },
                    on(db, 'lessons') && { icon: 'user-check', label: 'Book a lesson', onPress: () => router.push('/lessons') },
                    on(db, 'services') &&
                      canAskForExtras(me) && {
                        icon: 'shopping-bag',
                        label: 'Request a service',
                        onPress: () => router.push('/service-request'),
                      },
                    on(db, 'messages') && {
                      icon: 'message-circle',
                      label: 'Message the yard',
                      onPress: () => router.push(`/thread/${me.id}`),
                    },
                  ]}
                />
              </View>
            ),
          },
          {
            key: 'horses',
            title: 'Your horses',
            node: (
              <Section
                title={horses.length === 1 ? 'Your horse' : 'Your horses'}
                action={horses.length ? { label: 'Add another', onPress: () => router.push('/setup/horse?fresh=1') } : undefined}
              >
                {horses.map((h) => (
                  <HorseCard key={h.id} horse={h} db={db} />
                ))}
                {!horses.length && (
                  <Card>
                    <Empty
                      icon="heart"
                      text="Their feeds, rugs, vaccinations and visits all live here, for you and the yard."
                      action={{ label: 'Add your horse', icon: 'plus', onPress: () => router.push('/setup/horse?fresh=1') }}
                    />
                  </Card>
                )}
              </Section>
            ),
          },
          {
            key: 'requests',
            title: 'Your requests',
            node:
              requests.length > 0 ? (
                <Section
                  title="Your requests"
                  action={on(db, 'requests') ? { label: 'New', onPress: () => router.push('/care-request') } : undefined}
                >
                  <Card style={{ paddingVertical: 4 }}>
                    {requests.map((r, i) => (
                      <ListItem
                        key={r.id}
                        last={i === requests.length - 1}
                        title={r.what}
                        subtitle={`${horseName(r.horseId)} · ${relativeDay(r.date)}`}
                        left={
                          <IconBadge name={r.service ? 'shopping-bag' : 'home'} tone={r.service ? 'saddle' : 'moss'} size={38} />
                        }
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
            node: (
              <Section title="This week" action={{ label: 'Open diary', onPress: () => router.push('/owner/diary') }}>
                <UpcomingList items={items} />
              </Section>
            ),
          },
          {
            key: 'account',
            title: 'Your account',
            place: 'side',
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
