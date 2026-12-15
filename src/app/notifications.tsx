import { type Href, Stack, router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Empty, Icon, ListItem, Screen, Small } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { formatTime } from '@/data/util';
import { colors, fonts, space } from '@/theme';

/** Everything that has been pushed to this person, newest first. */
export default function NotificationsScreen() {
  const { db, mutate } = useStore();
  const me = useMe();
  const mine = db.notifications.filter((n) => n.userId === me.id).sort((a, b) => (a.at < b.at ? 1 : -1));
  const unread = mine.filter((n) => !n.read).length;

  const open = (id: string, href?: string) => {
    mutate((d) => {
      const n = d.notifications.find((x) => x.id === id);
      if (n) n.read = true;
    });
    if (href) router.push(href as Href);
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Notifications' }} />
      <Screen>
        <Small style={{ marginBottom: space.md }}>
          {me.role === 'owner'
            ? "You're notified when the yard opens new lesson times or answers one of your requests, and about vaccinations: 30 and 14 days before a booster is due, 48 and 24 hours before, then every day while it's overdue."
            : "You're notified when a horse owner sends the yard a request."}
        </Small>
        {unread > 0 && (
          <View style={{ alignItems: 'flex-start', marginBottom: space.md }}>
            <Button
              small
              variant="secondary"
              icon="check"
              label="Mark all as read"
              onPress={() =>
                mutate((d) => {
                  for (const n of d.notifications) if (n.userId === me.id) n.read = true;
                })
              }
            />
          </View>
        )}
        {mine.length === 0 ? (
          <Empty icon="bell" text="Nothing yet." />
        ) : (
          <Card style={{ paddingVertical: 0 }}>
            {mine.map((n, i) => (
              <ListItem
                key={n.id}
                last={i === mine.length - 1}
                title={n.title}
                subtitle={`${n.body}\n${formatTime(n.at)}`}
                onPress={() => open(n.id, n.href)}
                left={
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: n.kind === 'vaccination' ? colors.roseSoft : colors.moss,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon
                      name={
                        n.kind === 'vaccination'
                          ? 'shield'
                          : n.kind === 'payment'
                            ? 'credit-card'
                            : n.kind === 'farrier'
                              ? 'tool'
                              : n.kind === 'join'
                                ? 'user-plus'
                                : n.kind === 'left'
                                  ? 'user-minus'
                                  : n.kind === 'setup'
                                    ? 'clipboard'
                                    : 'user-check'
                      }
                      size={16}
                      color={n.kind === 'vaccination' ? colors.rose : colors.forest}
                    />
                  </View>
                }
                right={
                  !n.read ? <Text style={{ fontFamily: fonts.sansBold, fontSize: 18, color: colors.saddle }}>•</Text> : undefined
                }
              />
            ))}
          </Card>
        )}
      </Screen>
    </>
  );
}
