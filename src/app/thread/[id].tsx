import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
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
  // Someone who has left has no chat here any more, and a horse owner has only their own.
  if (me.role === 'owner' && id !== me.id) return <Redirect href="/owner/messages" />;
  if (!owner) return <Redirect href="/yard/messages" />;
  return (
    <>
      <Stack.Screen
        options={{
          title: me.role === 'yard' ? owner.name : 'Yard team',
          headerRight:
            me.role === 'yard'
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
