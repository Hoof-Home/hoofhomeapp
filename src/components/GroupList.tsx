import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Card, ListItem } from '@/components/ui';
import { Icon } from '@/components/ui';
import { barnOwners, groupOf, groupsFor, groupUnread } from '@/data/groups';
import { useMe, useStore } from '@/data/store';
import { formatTime } from '@/data/util';
import { colors, fonts, radius } from '@/theme';

/** A small count of unread messages. */
export function UnreadBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <View
      style={{
        backgroundColor: colors.saddle,
        borderRadius: 10,
        minWidth: 20,
        paddingHorizontal: 6,
        paddingVertical: 2,
        alignItems: 'center',
      }}
    >
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 11, color: colors.white }}>{n}</Text>
    </View>
  );
}

/** The barn group chats this person is in, with the last message and unread count. */
export function GroupList({ extra }: { extra?: React.ReactNode }) {
  const { db } = useStore();
  const me = useMe();
  const barns = groupsFor(db, me);
  if (!barns.length && !extra) return null;
  return (
    <Card style={{ paddingVertical: 0 }}>
      {extra}
      {barns.map((b, i) => {
        const g = groupOf(db, b);
        const last = g?.messages[g.messages.length - 1];
        const who = last && (last.fromId === me.id ? 'You' : db.users.find((u) => u.id === last.fromId)?.name.split(' ')[0]);
        const owners = barnOwners(db, b).length;
        return (
          <ListItem
            key={b}
            last={i === barns.length - 1}
            title={`${b} group`}
            subtitle={
              last
                ? `${who}: ${last.body}`.slice(0, 80)
                : `Yard team${owners ? ` and ${owners} horse owner${owners === 1 ? '' : 's'}` : ' · no horse owners yet'}`
            }
            left={
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.pill,
                  backgroundColor: colors.moss,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="users" size={18} color={colors.forest} />
              </View>
            }
            onPress={() => router.push(`/group/${encodeURIComponent(b)}`)}
            right={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                {last && <Text style={{ fontFamily: fonts.sans, fontSize: 11, color: colors.faint }}>{formatTime(last.at)}</Text>}
                <UnreadBadge n={groupUnread(db, b, me.id)} />
              </View>
            }
          />
        );
      })}
    </Card>
  );
}
