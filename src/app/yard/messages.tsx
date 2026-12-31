import { router } from 'expo-router';
import React, { useState } from 'react';

import { ChatList, groupChats, newestFirst, ownerChats } from '@/components/ChatList';
import { only } from '@/components/guards';
import { Tip } from '@/components/help';
import { Card, Empty, FilterChips, IconBadge, ListItem, Screen, SearchBox, matches } from '@/components/ui';
import { useMe, useStore } from '@/data/store';

type Show = 'all' | 'unread' | 'person' | 'group';

function YardMessages() {
  const { db } = useStore();
  const me = useMe();
  const [show, setShow] = useState<Show>('all');
  const [q, setQ] = useState('');
  // Staff have the barn groups; private conversations with owners stay with the yard owner.
  const staff = me.role === 'staff';
  const groups = groupChats(db, me);
  const people = staff ? [] : ownerChats(db, me);
  const all = newestFirst([...people, ...groups]);
  const unread = all.filter((c) => c.unread > 0);
  // Once the last unread one has been read there's nothing left to filter to.
  const now: Show = show === 'unread' && !unread.length ? 'all' : show;
  const chats = (now === 'all' ? all : now === 'unread' ? unread : all.filter((c) => c.kind === now)).filter((c) =>
    matches(q, c.title),
  );

  return (
    <Screen>
      <Tip screen="messages" />
      {all.length > 8 && <SearchBox value={q} onChange={setQ} placeholder="Search by owner or horse" />}
      {!staff && people.length > 0 && (
        <FilterChips
          label="Show"
          value={now}
          onChange={setShow}
          options={[
            { key: 'all' as Show, label: 'All' },
            ...(unread.length ? [{ key: 'unread' as Show, label: 'Unread', count: unread.length }] : []),
            { key: 'person' as Show, label: 'Horse owners' },
            { key: 'group' as Show, label: 'Barn groups' },
          ]}
        />
      )}
      {!all.length ? (
        <Card>
          <Empty icon="message-circle" text="Chats show here once your yard has barns and horse owners." />
        </Card>
      ) : (
        <ChatList
          chats={chats}
          top={
            people.length > 0 && !q && now !== 'unread' ? (
              <ListItem
                title="Message everyone"
                subtitle="One message to all your liveries, or just some of them"
                left={<IconBadge name="megaphone" tone="forest" size={44} />}
                onPress={() => router.push('/broadcast')}
              />
            ) : !chats.length ? (
              <Empty icon="search" text={`No chats match “${q.trim()}”.`} />
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

export default only(['yard', 'staff'], YardMessages, 'messages');
