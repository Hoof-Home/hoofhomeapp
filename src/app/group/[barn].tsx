import { Redirect, Stack, useLocalSearchParams } from 'expo-router';

import { only } from '@/components/guards';
import { GroupView } from '@/components/ThreadView';
import { inGroup } from '@/data/groups';
import { useMe, useStore } from '@/data/store';

/** A barn's group chat, for the yard team and that barn's horse owners. */
function GroupScreen() {
  const { barn: raw } = useLocalSearchParams<{ barn: string }>();
  const barn = decodeURIComponent(raw ?? '');
  const { db } = useStore();
  const me = useMe();
  if (!inGroup(db, me, barn)) return <Redirect href={me.role === 'owner' ? '/owner/messages' : '/yard/messages'} />;
  return (
    <>
      <Stack.Screen options={{ title: `${barn} group` }} />
      <GroupView barn={barn} />
    </>
  );
}

export default only(['yard', 'staff', 'owner'], GroupScreen, 'messages');
