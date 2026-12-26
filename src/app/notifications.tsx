import { type Href, Stack, router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { notificationIcon } from '@/components/NotificationHost';
import { Card, Empty, IconBadge, LinkText, ListItem, Screen, Section, Small } from '@/components/ui';
import { on } from '@/data/features';
import { useMe, useStore } from '@/data/store';
import type { AppNotification } from '@/data/types';
import { shortWhen } from '@/data/util';
import { colors, space } from '@/theme';

/** Everything that has been pushed to this person, newest first, with what's new on top. */
export default function NotificationsScreen() {
  const { db, mutate } = useStore();
  const me = useMe();
  // What was new when the page opened stays under New, so a row doesn't jump away as it's tapped.
  const [fresh] = useState(() => new Set(db.notifications.filter((n) => n.userId === me.id && !n.read).map((n) => n.id)));
  const [cleared, setCleared] = useState(false);
  const mine = db.notifications.filter((n) => n.userId === me.id).sort((a, b) => (a.at < b.at ? 1 : -1));
  const isNew = (n: AppNotification) => !n.read || (!cleared && fresh.has(n.id));
  const news = mine.filter(isNew);
  const earlier = mine.filter((n) => !isNew(n));

  const open = (id: string, href?: string) => {
    mutate((d) => {
      const n = d.notifications.find((x) => x.id === id);
      if (n) n.read = true;
    });
    if (href) router.push(href as Href);
  };
  const readAll = () => {
    mutate((d) => {
      for (const n of d.notifications) if (n.userId === me.id) n.read = true;
    });
    setCleared(true);
  };

  const list = (items: AppNotification[]) => (
    <Card style={{ paddingVertical: 4 }}>
      {items.map((n, i) => (
        <ListItem
          key={n.id}
          last={i === items.length - 1}
          title={n.title}
          subtitle={n.body}
          strong={!n.read}
          onPress={() => open(n.id, n.href)}
          left={<IconBadge name={notificationIcon(n.kind)} tone={TONES[n.kind] ?? 'moss'} size={40} />}
          right={
            <View style={{ alignItems: 'flex-end', gap: 6, minWidth: 40 }}>
              <Small style={{ fontSize: 12, lineHeight: 16 }}>{shortWhen(n.at)}</Small>
              {!n.read && (
                <View
                  accessibilityLabel="Unread"
                  style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.saddle }}
                />
              )}
            </View>
          }
        />
      ))}
    </Card>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Notifications' }} />
      <Screen>
        {mine.length === 0 && (
          <Empty
            icon="bell"
            title="You’re up to date"
            text={
              me.role === 'owner'
                ? 'You’ll hear when the yard answers a request, sends an invoice or opens lessons, and before your horse’s boosters are due.'
                : 'You’ll hear when a horse owner sends a request, and about anything that needs you.'
            }
          />
        )}
        {news.length > 0 && (
          <Section title="New" action={news.some((n) => !n.read) ? { label: 'Mark all as read', onPress: readAll } : undefined}>
            {list(news)}
          </Section>
        )}
        {earlier.length > 0 && <Section title={news.length ? 'Earlier' : 'All read'}>{list(earlier)}</Section>}
        {me.role === 'owner' && on(db, 'vaccineReminders') && mine.length > 0 && (
          <Small style={{ marginBottom: space.sm }}>
            Booster reminders come 30 and 14 days before they’re due, 2 days and 1 day before, then every day until it’s done.
          </Small>
        )}
        {mine.length > 0 && (
          <LinkText
            icon="moon"
            label="Set quiet hours"
            onPress={() => router.push('/profile')}
            style={{ alignSelf: 'flex-start' }}
          />
        )}
      </Screen>
    </>
  );
}

const TONES: Partial<Record<AppNotification['kind'], 'rose' | 'saddle'>> = {
  vaccination: 'rose',
  closing: 'rose',
  payment: 'saddle',
};
