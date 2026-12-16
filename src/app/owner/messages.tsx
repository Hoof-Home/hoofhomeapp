import { router } from 'expo-router';

import { GroupList, UnreadBadge } from '@/components/GroupList';
import { Tip } from '@/components/help';
import { ThreadView } from '@/components/ThreadView';
import { Icon, ListItem, Screen, Small } from '@/components/ui';
import { groupsFor } from '@/data/groups';
import { useMe, useStore } from '@/data/store';
import { formatTime, unreadCount } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';
import { only } from '@/components/guards';
import { Text, View } from 'react-native';

// Horse owners have their private conversation with the yard team, and a group chat for each barn their horses are in.
function OwnerMessages() {
  const { db } = useStore();
  const me = useMe();
  if (!groupsFor(db, me).length) {
    return (
      <>
        <Tip screen="messages" />
        <ThreadView ownerId={me.id} />
      </>
    );
  }
  const t = db.threads.find((x) => x.ownerId === me.id);
  const last = t?.messages[t.messages.length - 1];
  return (
    <Screen>
      <Tip screen="messages" />
      <GroupList
        extra={
          <ListItem
            title="Yard team"
            subtitle={
              last ? `${last.fromId === me.id ? 'You: ' : ''}${last.body}`.slice(0, 80) : 'Just you and the yard: private'
            }
            left={
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.pill,
                  backgroundColor: colors.forest,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="message-circle" size={18} color={colors.cream} />
              </View>
            }
            onPress={() => router.push(`/thread/${me.id}`)}
            right={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                {last && <Text style={{ fontFamily: fonts.sans, fontSize: 11, color: colors.faint }}>{formatTime(last.at)}</Text>}
                <UnreadBadge n={unreadCount(db, me.id, 'owner', me.id)} />
              </View>
            }
          />
        }
      />
      <Small style={{ marginTop: space.xs }}>
        Your barn group is everyone with a horse in that barn, and the yard team. Your chat with the yard team is private.
      </Small>
    </Screen>
  );
}

export default only(['owner'], OwnerMessages, 'messages');
