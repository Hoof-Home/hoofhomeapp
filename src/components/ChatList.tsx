import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { barnOwners, groupOf, groupUnread, groupsFor } from '@/data/groups';
import type { DB, Message, User } from '@/data/types';
import { horseNames, shortWhen, unreadCount } from '@/data/util';
import { colors, fonts, tabular } from '@/theme';

import { Card, IconBadge, ListItem, PersonAvatar, Small } from './ui';

export type Chat = {
  key: string;
  kind: 'person' | 'group';
  title: string;
  /** The last message, or what the chat is for when there isn't one yet. */
  text: string;
  /** When the last message came. */
  at?: string;
  unread: number;
  left: React.ReactNode;
  onPress: () => void;
};

/** A small count of unread messages. */
export function UnreadBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <View
      accessibilityLabel={`${n} unread`}
      style={{
        backgroundColor: colors.saddle,
        borderRadius: 10,
        minWidth: 20,
        height: 20,
        paddingHorizontal: 6,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={[{ fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 14, color: colors.white }, tabular]}>
        {n > 99 ? '99+' : n}
      </Text>
    </View>
  );
}

/** The start of the last message, saying who it's from when it isn't plain. */
function preview(last: Message | undefined, from: string | undefined, none: string): string {
  return last ? `${from ? `${from}: ` : ''}${last.body.replace(/\s+/g, ' ')}` : none;
}

/** The barn group chats this person is in. */
export function groupChats(db: DB, me: User): Chat[] {
  return groupsFor(db, me).map((barn) => {
    const messages = groupOf(db, barn)?.messages ?? [];
    const last = messages[messages.length - 1];
    const from = last && (last.fromId === me.id ? 'You' : db.users.find((u) => u.id === last.fromId)?.name.split(' ')[0]);
    const owners = barnOwners(db, barn).length;
    return {
      key: `group:${barn}`,
      kind: 'group' as const,
      title: `${barn} group`,
      text: preview(
        last,
        from,
        `Yard team${owners ? ` and ${owners} horse owner${owners === 1 ? '' : 's'}` : ' · no horse owners yet'}`,
      ),
      at: last?.at,
      unread: groupUnread(db, barn, me.id),
      left: <IconBadge name="users" size={44} />,
      onPress: () => router.push(`/group/${encodeURIComponent(barn)}`),
    };
  });
}

/** The yard owner's private conversations, one for each horse owner. */
export function ownerChats(db: DB, me: User): Chat[] {
  return db.users
    .filter((u) => u.role === 'owner')
    .map((o) => {
      const messages = db.threads.find((t) => t.ownerId === o.id)?.messages ?? [];
      const last = messages[messages.length - 1];
      return {
        key: o.id,
        kind: 'person' as const,
        title: [o.name, horseNames(db, o.id)].filter(Boolean).join(' · '),
        text: preview(last, last?.fromId === me.id ? 'You' : undefined, 'No messages yet'),
        at: last?.at,
        unread: unreadCount(db, o.id, 'yard', me.id),
        left: <PersonAvatar name={o.name} size={44} />,
        onPress: () => router.push(`/thread/${o.id}`),
      };
    });
}

/** A horse owner's private conversation with the yard. */
export function yardChat(db: DB, me: User): Chat {
  const messages = db.threads.find((t) => t.ownerId === me.id)?.messages ?? [];
  const last = messages[messages.length - 1];
  return {
    key: 'yard',
    kind: 'person',
    title: 'Yard team',
    text: preview(last, last?.fromId === me.id ? 'You' : undefined, 'Just you and the yard: private'),
    at: last?.at,
    unread: unreadCount(db, me.id, 'owner', me.id),
    left: <IconBadge name="message-circle" tone="forest" size={44} />,
    onPress: () => router.push(`/thread/${me.id}`),
  };
}

/** Newest first; the ones nobody has written in yet go at the end, by name. */
export function newestFirst(chats: Chat[]): Chat[] {
  return [...chats].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '') || a.title.localeCompare(b.title));
}

/** Conversations in one list, like any messaging app: the last message, when it came, and what's unread. */
export function ChatList({ chats, top }: { chats: Chat[]; top?: React.ReactNode }) {
  if (!chats.length && !top) return null;
  return (
    <Card style={{ paddingVertical: 4 }}>
      {top}
      {chats.map((c, i) => (
        <ListItem
          key={c.key}
          last={i === chats.length - 1}
          title={c.title}
          subtitle={c.text}
          numberOfLines={1}
          strong={c.unread > 0}
          left={c.left}
          onPress={c.onPress}
          right={
            c.at || c.unread ? (
              <View style={{ alignItems: 'flex-end', gap: 4, minWidth: 40 }}>
                {!!c.at && (
                  <Small
                    style={[
                      { fontSize: 12, lineHeight: 16 },
                      c.unread > 0 && { color: colors.saddle, fontFamily: fonts.sansBold },
                    ]}
                  >
                    {shortWhen(c.at)}
                  </Small>
                )}
                <UnreadBadge n={c.unread} />
              </View>
            ) : undefined
          }
        />
      ))}
    </Card>
  );
}
