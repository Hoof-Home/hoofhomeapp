import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Linking, View } from 'react-native';

import { BalanceCard, HorseCard, LedgerList } from '@/components/shared';
import { Button, Card, Empty, KeyValue, Row, Screen, Section, Spacer } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { OwnerChecklist, confirmRemove } from '@/components/people';
import { OwnerNotice } from '@/components/YardData';
import { balance, emergencyLabel } from '@/data/util';
import { space } from '@/theme';
import { only } from '@/components/guards';
import { on } from '@/data/features';

/** One livery client: contact details and horses for the yard owner and staff; their account and checklist for the yard owner. */
function Client() {
  const { id, remove } = useLocalSearchParams<{ id: string; remove?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  // Staff get the contact details and horses; billing, the checklist and removing people stay with the yard owner.
  const staff = me.role === 'staff';
  const owner = db.users.find((u) => u.id === id);
  if (!owner)
    return (
      <Screen>
        <Empty text="Client not found." />
      </Screen>
    );
  const horses = db.horses.filter((h) => h.ownerId === owner.id);

  return (
    <>
      <Stack.Screen options={{ title: owner.name }} />
      <Screen>
        {!staff && owner.role === 'owner' && (owner.notice || remove === '1') && (
          <View style={{ marginBottom: space.lg }}>
            <OwnerNotice owner={owner} open />
          </View>
        )}
        <Row style={{ marginBottom: space.xl, flexWrap: 'wrap' }}>
          {!!owner.phone && (
            <Button
              small
              icon="phone"
              label="Call"
              onPress={() => Linking.openURL(`tel:${owner.phone.replace(/[^\d+]/g, '')}`)}
            />
          )}
          {!!owner.email && (
            <Button
              small
              variant="secondary"
              icon="mail"
              label="Email"
              onPress={() => Linking.openURL(`mailto:${owner.email}`)}
            />
          )}
          {!staff && on(db, 'messages') && (
            <Button small icon="message-circle" label="Message" onPress={() => router.push(`/thread/${owner.id}`)} />
          )}
          {!staff && on(db, 'billing') && (
            <Button
              small
              variant="secondary"
              icon="file-plus"
              label="Invoice"
              onPress={() => router.push(`/invoice/new?ownerId=${owner.id}`)}
            />
          )}
        </Row>
        <Section title="Contact">
          <Card style={{ paddingVertical: 4 }}>
            <KeyValue label="Mobile" value={owner.phone} />
            <KeyValue label="Email" value={owner.email} />
            <KeyValue label="Next of kin" value={emergencyLabel(owner.emergency, owner.emergencyContact)} last />
          </Card>
        </Section>
        {!staff && owner.role === 'owner' && (
          <Section title="Checklist">
            <Card>
              <OwnerChecklist db={db} owner={owner} meId={me.id} mutate={mutate} />
            </Card>
          </Section>
        )}
        <Section title="Horses">
          {horses.length ? horses.map((h) => <HorseCard key={h.id} horse={h} db={db} />) : <Empty text="No horses yet." />}
        </Section>
        {!staff && on(db, 'billing') && (
          <Section title="Account">
            <BalanceCard amount={balance(db, owner.id)} label="Running tally" />
            <Spacer h={space.md} />
            <LedgerList db={db} ownerId={owner.id} />
          </Section>
        )}
        {!staff && (
          <>
            <Spacer h={space.lg} />
            {owner.role === 'owner' ? (
              !owner.notice && remove !== '1' && <OwnerNotice owner={owner} />
            ) : (
              <Button
                variant="danger"
                icon="user-x"
                label={`Remove ${owner.name.split(' ')[0]} from the yard`}
                onPress={() =>
                  confirmRemove(db, owner, mutate, () => (router.canGoBack() ? router.back() : router.replace('/yard/yard')))
                }
              />
            )}
          </>
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'staff'], Client);
