import { Tip } from '@/components/help';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { requestsOn } from '@/data/requests';
import { BrandHeader, HorseCard, NoticeTicker, Stat, UpcomingList, agendaFor, greeting } from '@/components/shared';
import { attentionFor } from '@/components/attention';
import { ClosingBanner } from '@/components/YardData';
import { Button, Card, Icon, ListItem, Pill, Row, Screen, Section, Small, Spacer } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { addDays, formatDate, money, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { on } from '@/data/features';
import { Arranged } from '@/components/Arranged';

/** Today, for the yard owner and for yard staff. Staff don't see money or vaccinations. */
export default function YardToday() {
  const { db, mutate } = useStore();
  const me = useMe();
  const staff = me.role === 'staff';
  const t = today();
  const vetCare = db.horses.filter((h) => h.underVetCare);
  const vacc = !staff && on(db, 'vaccineReminders');
  const dueSoon = !vacc
    ? []
    : db.horses.flatMap((h) =>
        h.vaccinations.filter((v) => v.nextDue && v.nextDue >= t && v.nextDue <= addDays(t, 30)).map((v) => ({ horse: h, v })),
      );
  const items = agendaFor(db, { yardView: staff ? 'staff' : 'yard' });
  const unread = db.notifications.filter((n) => n.userId === me.id && !n.read).length;
  const attention = attentionFor(db, me.role).count;

  const requestsLeft = requestsOn(db, t).filter((i) => !i.done && !i.notDone).length;
  return (
    <Screen edges={['top']}>
      <Tip screen="home" />
      <BrandHeader
        greeting={greeting(me.name)}
        subtitle={`${db.yard.name} · ${formatDate(t)}`}
        onAvatar={() => router.push('/profile')}
        bell={{ count: unread, onPress: () => router.push('/notifications') }}
      />

      <ClosingBanner />
      {on(db, 'noticeboard') && <NoticeTicker db={db} />}

      {me.role === 'yard' && db.yard.setupDone === false && (
        <Card tone="saddle" onPress={() => router.push('/setup/yard')} style={{ marginBottom: space.lg }}>
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.saddle }}>Finish setting up your yard</Text>
          <Small style={{ marginTop: 2 }}>
            Barns and stables, staff, billing, your price list and the code for horse owners.
          </Small>
          <Spacer h={space.sm} />
          <Button small icon="arrow-right" label="Carry on" onPress={() => router.push('/setup/yard')} />
        </Card>
      )}

      <Arranged
        screen="home"
        sections={[
          {
            key: 'stats',
            title: 'Numbers',
            node: (
              <Row style={{ marginBottom: space.xl }} gap={space.sm}>
                <Stat value={db.horses.length} label="Horses" onPress={() => router.push('/yard/horses')} />
                <Stat
                  value={vetCare.length}
                  label="Vet care"
                  alert={vetCare.length > 0}
                  onPress={() =>
                    vetCare.length === 1
                      ? router.push({ pathname: '/horse/[id]', params: { id: vetCare[0].id } })
                      : router.navigate({ pathname: '/yard/horses', params: { filter: 'vet', at: String(Date.now()) } })
                  }
                />
                <Stat value={attention} label="To do" alert={attention > 0} onPress={() => router.push('/attention?by=day')} />
              </Row>
            ),
          },
          {
            key: 'actions',
            title: 'Quick actions',
            node: (
              <Row style={{ flexWrap: 'wrap', marginBottom: space.xl }}>
                {(on(db, 'requests') || on(db, 'services')) && (
                  <Button
                    small
                    variant={requestsLeft ? 'primary' : 'secondary'}
                    icon="check-square"
                    label={requestsLeft ? `Today's requests · ${requestsLeft} to do` : "Today's requests"}
                    onPress={() => router.push('/requests')}
                  />
                )}
                {!staff && on(db, 'messages') && (
                  <Button small icon="radio" label="Message all" onPress={() => router.push('/broadcast')} />
                )}
                {on(db, 'noticeboard') && (
                  <Button small variant="secondary" icon="clipboard" label="Post update" onPress={() => router.push('/notice')} />
                )}
                {!staff && (
                  <>
                    {on(db, 'lessons') && (
                      <Button
                        small
                        variant="secondary"
                        icon="user-check"
                        label="Lessons"
                        onPress={() => router.push('/lessons')}
                      />
                    )}
                    {on(db, 'events') && (
                      <Button
                        small
                        variant="secondary"
                        icon="calendar"
                        label="Add event"
                        onPress={() => router.push('/event/edit')}
                      />
                    )}
                    {on(db, 'billing') && (
                      <Button
                        small
                        variant="secondary"
                        icon="file-plus"
                        label="New invoice"
                        onPress={() => router.push('/invoice/new')}
                      />
                    )}
                    <Button
                      small
                      variant="secondary"
                      icon="bar-chart-2"
                      label="Reports"
                      onPress={() => router.push('/reports')}
                    />
                    <Button small variant="secondary" icon="tag" label="Pricing" onPress={() => router.push('/pricing')} />
                    <Button small variant="secondary" icon="sliders" label="Features" onPress={() => router.push('/features')} />
                  </>
                )}
              </Row>
            ),
          },
          {
            key: 'attention',
            title: 'Needs attention',
            node: (
              <Pressable
                onPress={() => router.push('/attention')}
                accessibilityRole="button"
                accessibilityLabel={`Needs attention: ${attention}`}
                style={({ pressed }) => [{ marginBottom: space.xl }, pressed && { opacity: 0.7 }]}
              >
                <Card tone={attention > 0 ? 'rose' : 'moss'}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>Needs attention</Text>
                      <Small>{attention > 0 ? 'Tap to see the list' : 'All clear'}</Small>
                    </View>
                    <Text style={{ fontFamily: fonts.serif, fontSize: 32, color: attention > 0 ? colors.rose : colors.forest }}>
                      {attention}
                    </Text>
                    <Icon name="chevron-right" size={20} color={colors.faint} />
                  </Row>
                </Card>
              </Pressable>
            ),
          },
          {
            key: 'vetcare',
            title: 'Under vet care',
            node:
              vetCare.length > 0 ? (
                <Section title="Under vet care">
                  {vetCare.map((h) => (
                    <View key={h.id}>
                      <HorseCard horse={h} db={db} showOwner />
                    </View>
                  ))}
                </Section>
              ) : null,
          },
          {
            key: 'vaccinations',
            title: 'Vaccinations due soon',
            node:
              dueSoon.length > 0 ? (
                <Section title="Vaccinations due soon">
                  <Card style={{ paddingVertical: 0 }}>
                    {dueSoon.map(({ horse, v }, i) => (
                      <ListItem
                        key={`${horse.id}-${v.id}`}
                        last={i === dueSoon.length - 1}
                        title={`${horse.name} · ${v.type}`}
                        subtitle={`Booster due ${formatDate(v.nextDue!, { year: true })} · owner reminded`}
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
                <UpcomingList items={items} days={7} />
              </Section>
            ),
          },
        ]}
      />
    </Screen>
  );
}
