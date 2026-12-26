import { Stack, router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { MoreMenu } from '@/components/MoreMenu';
import { toast } from '@/components/Toast';
import { Body, Button, Card, Empty, Pill, Row, Screen, Small, Strong } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { formatDate, relativeDay } from '@/data/util';
import { space } from '@/theme';

/** The yard noticeboard: everyone can read it; the yard owner and staff post, edit and pin or unpin notices; the yard owner takes them down. */
function NoticeboardPage() {
  const { db, mutate } = useStore();
  const me = useMe();
  const canPost = me.role === 'yard' || me.role === 'staff';
  const items = [...db.updates].sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.date < b.date ? 1 : -1));
  const day = (iso: string) => (relativeDay(iso) === formatDate(iso) ? formatDate(iso, { year: true }) : relativeDay(iso));
  const lower = (s: string) => s.replace(/^(Today|Yesterday|Tomorrow)$/, (w) => w.toLowerCase());

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Noticeboard',
          headerRight:
            canPost && items.length > 0
              ? () => <Button small icon="plus" label="Post" onPress={() => router.push('/notice')} />
              : undefined,
        }}
      />
      <Screen>
        {items.length === 0 && (
          <Empty
            icon="clipboard"
            title={canPost ? 'Nothing on the board yet' : undefined}
            text={
              canPost
                ? 'Post turnout changes, closures and reminders here, and everyone at the yard sees them.'
                : 'Nothing on the noticeboard yet.'
            }
            action={canPost ? { label: 'Post a notice', onPress: () => router.push('/notice') } : undefined}
          />
        )}
        {items.map((u) => (
          <Card key={u.id} tone={u.pinned ? 'saddle' : 'paper'} style={{ marginBottom: space.md }}>
            <Row style={{ alignItems: 'flex-start' }} gap={space.md}>
              <View style={{ flex: 1 }}>
                {u.pinned && (
                  <View style={{ marginBottom: 8, alignItems: 'flex-start' }}>
                    <Pill icon="bookmark" label="Pinned" />
                  </View>
                )}
                <Strong style={{ fontSize: 17, lineHeight: 24 }}>{u.title}</Strong>
                <Small>
                  {day(u.date)}
                  {u.edited ? ` · changed ${lower(relativeDay(u.edited))}` : ''}
                </Small>
              </View>
              {canPost && (
                <MoreMenu
                  title={u.title}
                  label={`More for “${u.title}”`}
                  items={[
                    {
                      icon: 'bookmark',
                      label: u.pinned ? 'Unpin it' : 'Pin it to the top',
                      onPress: () =>
                        mutate((d) => {
                          const x = d.updates.find((n) => n.id === u.id);
                          if (x) x.pinned = !u.pinned;
                        }),
                    },
                    {
                      icon: 'edit-2',
                      label: 'Change it',
                      onPress: () => router.push({ pathname: '/notice', params: { id: u.id } }),
                    },
                    me.role === 'yard' && {
                      icon: 'trash-2',
                      label: 'Take it down',
                      danger: true,
                      onPress: () => {
                        mutate((d) => {
                          d.updates = d.updates.filter((x) => x.id !== u.id);
                        });
                        toast('Notice taken down', { undo: () => mutate((d) => void d.updates.push(u)) });
                      },
                    },
                  ]}
                />
              )}
            </Row>
            {!!u.body && <Body style={{ marginTop: space.sm }}>{u.body}</Body>}
          </Card>
        ))}
      </Screen>
    </>
  );
}

export default only(['yard', 'staff', 'owner'], NoticeboardPage, 'noticeboard');
