import React from 'react';

import { ChatList, groupChats, yardChat } from '@/components/ChatList';
import { only } from '@/components/guards';
import { Tip } from '@/components/help';
import { ThreadView } from '@/components/ThreadView';
import { Screen, Small } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { space } from '@/theme';

// Horse owners have their private conversation with the yard team, and a group chat for each barn their horses are in.
function OwnerMessages() {
  const { db } = useStore();
  const me = useMe();
  const groups = groupChats(db, me);
  if (!groups.length) {
    return (
      <>
        <Tip screen="messages" />
        <ThreadView ownerId={me.id} />
      </>
    );
  }
  return (
    <Screen>
      <Tip screen="messages" />
      <ChatList chats={[yardChat(db, me), ...groups]} />
      <Small style={{ marginTop: space.md }}>
        Your chat with the yard team is private. A barn group is everyone with a horse in that barn, and the yard team.
      </Small>
    </Screen>
  );
}

export default only(['owner'], OwnerMessages, 'messages');
