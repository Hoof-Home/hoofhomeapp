import { Stack, router, useLocalSearchParams } from 'expo-router';

import { ThreadView } from '@/components/ThreadView';
import { IconButton } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { horseNames } from '@/data/util';
import { only } from '@/components/guards';

/** A conversation, keyed by the horse owner's id. */
function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useStore();
  const me = useMe();
  const owner = db.users.find((u) => u.id === id);
  const title =
    me.role === 'yard' ? (owner ? [owner.name, horseNames(db, owner.id)].filter(Boolean).join(' · ') : 'Message') : 'Yard team';
  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight:
            me.role === 'yard' && owner
              ? () => <IconButton name="user" onPress={() => router.push(`/client/${owner.id}`)} />
              : undefined,
        }}
      />
      <ThreadView ownerId={id} />
    </>
  );
}

export default only(['yard', 'owner'], ThreadScreen, 'messages');
