import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Linking } from 'react-native';

import { only } from '@/components/guards';
import { ThreadView } from '@/components/ThreadView';
import { IconButton, Row } from '@/components/ui';
import { useMe, useStore } from '@/data/store';

/** A conversation, keyed by the horse owner's id. */
function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useStore();
  const me = useMe();
  const owner = db.users.find((u) => u.id === id);
  return (
    <>
      <Stack.Screen
        options={{
          title: me.role === 'yard' ? (owner?.name ?? 'Message') : 'Yard team',
          headerRight:
            me.role === 'yard' && owner
              ? () => (
                  <Row gap={0}>
                    {!!owner.phone && (
                      <IconButton
                        name="phone"
                        label={`Call ${owner.name}`}
                        onPress={() => Linking.openURL(`tel:${owner.phone.replace(/[^\d+]/g, '')}`)}
                      />
                    )}
                    <IconButton name="user" label={`Open ${owner.name}`} onPress={() => router.push(`/client/${owner.id}`)} />
                  </Row>
                )
              : undefined,
        }}
      />
      <ThreadView ownerId={id} />
    </>
  );
}

export default only(['yard', 'owner'], ThreadScreen, 'messages');
