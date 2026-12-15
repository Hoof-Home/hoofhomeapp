import { Tip } from '@/components/help';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button, Card, ListItem, PersonAvatar, Screen, Spacer } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { formatTime, unreadCount } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { only } from '@/components/guards';

function YardMessages() {
  const { db } = useStore();
  const me = useMe();
  const owners = db.users
    .filter((u) => u.role === 'owner')
    .map((o) => {
      const t = db.threads.find((x) => x.ownerId === o.id);
      const last = t?.messages[t.messages.length - 1];
      return { o, last, unread: unreadCount(db, o.id, 'yard', me.id) };
    })
    .sort((a, b) => ((a.last?.at ?? '') < (b.last?.at ?? '') ? 1 : -1));

  return (
    <Screen>
      <Tip screen="messages" />
      <Button icon="radio" label="Message all liveries" onPress={() => router.push('/broadcast')} />
      <Spacer h={space.lg} />
      <Card style={{ paddingVertical: 0 }}>
        {owners.map(({ o, last, unread }, i) => (
          <ListItem
            key={o.id}
            last={i === owners.length - 1}
            title={o.name}
            subtitle={last ? `${last.fromId === me.id ? 'You: ' : ''}${last.body}`.slice(0, 80) : 'No messages yet'}
            left={<PersonAvatar name={o.name} />}
            onPress={() => router.push(`/thread/${o.id}`)}
            right={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                {last && <Text style={{ fontFamily: fonts.sans, fontSize: 11, color: colors.faint }}>{formatTime(last.at)}</Text>}
                {unread > 0 && (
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
                    <Text style={{ fontFamily: fonts.sansBold, fontSize: 11, color: colors.white }}>{unread}</Text>
                  </View>
                )}
              </View>
            }
          />
        ))}
      </Card>
    </Screen>
  );
}

export default only(['yard'], YardMessages, 'messages');
