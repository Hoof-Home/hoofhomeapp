import { Stack, router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Body, Button, Card, Empty, Icon, IconButton, Row, Screen, Small, confirm } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { formatDate, relativeDay } from '@/data/util';
import { colors, fonts, space } from '@/theme';

/** The yard noticeboard: everyone can read it; the yard owner and staff post, edit and pin or unpin notices; the yard owner takes them down. */
function NoticeboardPage() {
  const { db, mutate } = useStore();
  const me = useMe();
  const canPost = me.role === 'yard' || me.role === 'staff';
  const items = [...db.updates].sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.date < b.date ? 1 : -1));

  return (
    <>
      <Stack.Screen options={{ title: 'Noticeboard' }} />
      <Screen>
        {canPost && (
          <View style={{ alignItems: 'flex-start', marginBottom: space.lg }}>
            <Button small icon="edit-3" label="Post an update" onPress={() => router.push('/notice')} />
          </View>
        )}
        {items.length === 0 ? (
          <Empty icon="clipboard" text="No yard updates yet." />
        ) : (
          items.map((u) => (
            <Card key={u.id} tone={u.pinned ? 'saddle' : 'paper'} style={{ marginBottom: space.md }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink }}>{u.title}</Text>
                  <Small>
                    {relativeDay(u.date) === formatDate(u.date) ? formatDate(u.date, { year: true }) : relativeDay(u.date)}
                    {u.pinned ? ' · pinned' : ''}
                    {u.edited ? ` · edited ${relativeDay(u.edited).replace(/^(Today|Yesterday|Tomorrow)$/, (w) => w.toLowerCase())}` : ''}
                  </Small>
                </View>
                {u.pinned && !canPost && <Icon name="bookmark" size={16} color={colors.saddle} />}
                {canPost && (
                  <>
                    <IconButton
                      name="bookmark"
                      label={u.pinned ? `Unpin “${u.title}”` : `Pin “${u.title}”`}
                      color={u.pinned ? colors.saddle : colors.faint}
                      onPress={() =>
                        mutate((d) => {
                          const x = d.updates.find((n) => n.id === u.id);
                          if (x) x.pinned = !x.pinned;
                        })
                      }
                    />
                    <IconButton
                      name="edit-2"
                      label={`Edit “${u.title}”`}
                      color={colors.faint}
                      onPress={() => router.push({ pathname: '/notice', params: { id: u.id } })}
                    />
                  </>
                )}
                {me.role === 'yard' && (
                  <IconButton
                    name="trash-2"
                    label={`Take down “${u.title}”`}
                    color={colors.faint}
                    onPress={() =>
                      confirm(`Take down “${u.title}”?`, () =>
                        mutate((d) => {
                          d.updates = d.updates.filter((x) => x.id !== u.id);
                        }),
                      )
                    }
                  />
                )}
              </Row>
              {!!u.body && <Body style={{ marginTop: space.sm }}>{u.body}</Body>}
            </Card>
          ))
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'staff', 'owner'], NoticeboardPage, 'noticeboard');
