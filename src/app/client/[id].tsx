import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';

import { only } from '@/components/guards';
import { MoreMenu } from '@/components/MoreMenu';
import { OwnerChecklist } from '@/components/people';
import { OwnerNotice, useRemove } from '@/components/RemovalNotice';
import { BalanceCard, HorseRow, LedgerList } from '@/components/shared';
import {
  Card,
  Empty,
  Facts,
  IconBadge,
  IconButton,
  ListItem,
  PersonAvatar,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  Strong,
  Tiles,
} from '@/components/ui';
import { Narrow, useWide } from '@/components/useWide';
import { WhoPays } from '@/components/WhoPays';
import { on } from '@/data/features';
import { goBack, upFrom } from '@/data/nav';
import { useMe, useStore } from '@/data/store';
import { balance, emergencyLabel, horseNames, phoneText } from '@/data/util';
import { colors, space } from '@/theme';

const call = (phone: string) => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`);

/** One horse owner: how to reach them and their horses, for the yard owner and staff; their account and checklist for the yard owner. */
function Client() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const wide = useWide();
  const { remove, sheet } = useRemove(() => goBack(upFrom('client', me.role)));
  // Staff get the contact details and horses; billing, the checklist and removing people stay with the yard owner.
  const staff = me.role === 'staff';
  const owner = db.users.find((u) => u.id === id);
  if (!owner)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Horse owner' }} />
        <Empty icon="user" text="They’re not on the yard any more." />
      </Screen>
    );
  const horses = db.horses.filter((h) => h.ownerId === owner.id);
  const first = owner.name.split(' ')[0];
  const kin = owner.emergency;
  const billing = !staff && on(db, 'billing');
  const owed = balance(db, owner.id);

  return (
    <>
      <Stack.Screen
        options={{
          title: owner.name,
          headerRight: staff
            ? undefined
            : () => (
                <MoreMenu
                  title={owner.name}
                  label={`More for ${owner.name}`}
                  items={[
                    // Once they're on notice, it's all in the card at the top.
                    !owner.notice && {
                      icon: 'user-x',
                      label: `Remove ${first} from the yard`,
                      danger: true,
                      onPress: () => remove(owner),
                    },
                  ]}
                />
              ),
        }}
      />
      <Screen roomy>
        <Row gap={space.lg} style={{ marginBottom: space.lg }}>
          <PersonAvatar name={owner.name} size={64} />
          <View style={{ flex: 1 }}>
            <Strong>{owner.role === 'owner' ? 'Horse owner' : owner.role === 'staff' ? 'Yard team' : 'Yard owner'}</Strong>
            <Small>{horseNames(db, owner.id) || 'No horses yet'}</Small>
          </View>
        </Row>
        {!staff && owner.role === 'owner' && <OwnerNotice owner={owner} />}
        <View style={{ marginBottom: 28 }}>
          <Tiles
            items={[
              !staff &&
                on(db, 'messages') && {
                  icon: 'message-circle',
                  label: 'Message',
                  onPress: () => router.push(`/thread/${owner.id}`),
                },
              !!owner.phone && { icon: 'phone', label: 'Call', onPress: () => call(owner.phone) },
              !!owner.email && { icon: 'mail', label: 'Email', onPress: () => Linking.openURL(`mailto:${owner.email}`) },
              billing && {
                icon: 'file-plus',
                label: 'New invoice',
                onPress: () => router.push(`/invoice/new?ownerId=${owner.id}`),
              },
            ]}
          />
        </View>

        <View style={wide ? { flexDirection: 'row', gap: 36, alignItems: 'flex-start' } : undefined}>
          <View style={wide ? { flex: 1 } : undefined}>
            <Section title="Horses">
              <Card list>
                {!horses.length && <Empty icon="horse" text={`${first} hasn’t added a horse yet.`} />}
                {horses.map((h, i) => (
                  <HorseRow key={h.id} horse={h} db={db} withOwner={false} last={i === horses.length - 1} />
                ))}
              </Card>
            </Section>
            {billing && (
              <Section title="Account">
                <BalanceCard
                  amount={owed}
                  label={`${first}’s balance`}
                  note={owed > 0.005 ? 'Still to pay' : owed < -0.005 ? 'In credit' : 'All settled'}
                />
                <Spacer h={space.md} />
                <LedgerList db={db} ownerId={owner.id} first={wide ? 8 : 4} />
              </Section>
            )}
          </View>

          <Narrow.Provider value={wide}>
            <View style={wide ? { width: 360 } : undefined}>
              {billing && owner.role === 'owner' && <WhoPays owner={owner} />}

              <Section title="Contact">
                <Card list>
                  <Facts
                    blanks
                    rows={[
                      ['Mobile', owner.phone],
                      ['Email', owner.email],
                      ...(kin?.name ? [] : ([['Next of kin', emergencyLabel(undefined, owner.emergencyContact)]] as const)),
                    ]}
                  />
                  {!!kin?.name && (
                    <View style={{ borderTopWidth: 1, borderTopColor: colors.oat }}>
                      <ListItem
                        last
                        title={kin.name}
                        subtitle={['Next of kin', kin.relation?.toLowerCase(), phoneText(kin.phone)].filter(Boolean).join(' · ')}
                        left={<IconBadge name="users" tone="rose" size={38} />}
                        side={
                          kin.phone ? (
                            <IconButton
                              name="phone"
                              size={18}
                              color={colors.saddle}
                              label={`Call ${kin.name}`}
                              onPress={() => call(kin.phone)}
                            />
                          ) : undefined
                        }
                      />
                    </View>
                  )}
                </Card>
              </Section>

              {!staff && owner.role === 'owner' && (db.yard.checklist ?? []).length > 0 && (
                <Section title="New owner checklist">
                  <Card>
                    <OwnerChecklist db={db} owner={owner} meId={me.id} mutate={mutate} />
                  </Card>
                </Section>
              )}
            </View>
          </Narrow.Provider>
        </View>
      </Screen>
      {sheet}
    </>
  );
}

export default only(['yard', 'staff'], Client);
