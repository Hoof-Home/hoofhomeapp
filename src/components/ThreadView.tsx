import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Text,
  TextInput,
  View,
} from 'react-native';

import { groupMembers, groupOf, markGroupRead, postToGroup } from '@/data/groups';
import { useMe, useStore } from '@/data/store';
import type { Message, Thread } from '@/data/types';
import { formatDate, relativeDay, toISODate, uid } from '@/data/util';
import { colors, fonts, radius, shadow, space } from '@/theme';

import { type Press, eased, noOutline, pressedStyle } from './press';
import { Empty, HorseAvatar, Icon, Pill, Row, Small, useColumn } from './ui';
import { useWide } from './useWide';

/** One conversation between the yard and a horse owner. */
export function ThreadView({ ownerId }: { ownerId: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const thread = db.threads.find((t) => t.ownerId === ownerId);
  const viewer = me.role === 'yard' ? 'lastReadByYard' : 'lastReadByOwner';
  const horses = me.role === 'yard' ? db.horses.filter((h) => h.ownerId === ownerId) : [];
  const first = db.users.find((u) => u.id === ownerId)?.name.split(' ')[0];

  const markRead = useCallback(() => {
    mutate((d) => {
      const t = d.threads.find((x) => x.ownerId === ownerId);
      if (t) t[viewer] = new Date().toISOString();
    });
  }, [mutate, ownerId, viewer]);

  useFocusEffect(markRead);

  const send = (body: string) => {
    const now = new Date().toISOString();
    mutate((d) => {
      let t = d.threads.find((x) => x.ownerId === ownerId);
      if (!t) {
        t = { id: uid('th'), ownerId, messages: [], lastReadByOwner: now, lastReadByYard: now } as Thread;
        d.threads.push(t);
      }
      t.messages.push({ id: uid('m'), fromId: me.id, body, at: now });
      t[viewer] = now;
    });
  };

  return (
    <ChatView
      messages={thread?.messages ?? []}
      onSend={send}
      top={
        // Which horses they're likely to be writing about, a tap away.
        horses.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space.sm, paddingBottom: space.md, paddingTop: 2 }}
          >
            {horses.map((h) => (
              <Pressable
                key={h.id}
                onPress={() => router.push(`/horse/${h.id}`)}
                accessibilityRole="link"
                accessibilityLabel={`Open ${h.name}`}
                style={({ pressed, hovered }: Press) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingVertical: 5,
                    paddingLeft: 6,
                    paddingRight: 14,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: hovered ? colors.taupe : '#EADFCF',
                    backgroundColor: colors.paper,
                  },
                  eased,
                  pressed && pressedStyle,
                ]}
              >
                <HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={28} />
                <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13.5, color: colors.ink }}>{h.name}</Text>
                {h.underVetCare && <Pill tone="rose" label="Vet care" />}
              </Pressable>
            ))}
          </ScrollView>
        )
      }
      empty={
        me.role === 'yard'
          ? `Just you and ${first ?? 'them'}. Nobody else sees what you write here.`
          : 'Just you and the yard. Feed changes, rugs, a question: anything goes.'
      }
    />
  );
}

/** A barn's group chat: the yard team and the owners of the horses in that barn. */
export function GroupView({ barn }: { barn: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const group = groupOf(db, barn);
  const { team } = groupMembers(db, barn);
  const names = (us: typeof team) => us.map((u) => (u.id === me.id ? 'You' : u.name)).join(', ');
  // Reading the chat clears its notifications too, so the bell doesn't keep counting them.
  const markRead = useCallback(
    () =>
      mutate((d) => {
        markGroupRead(d, barn, me.id);
        const href = `/group/${encodeURIComponent(barn)}`;
        for (const n of d.notifications) if (n.userId === me.id && n.href === href) n.read = true;
      }),
    [mutate, barn, me.id],
  );
  useFocusEffect(markRead);
  return (
    <ChatView
      messages={group?.messages ?? []}
      onSend={(body) => mutate((d) => postToGroup(d, barn, me.id, body))}
      names
      top={
        <Row
          gap={10}
          style={{
            backgroundColor: colors.paper,
            borderWidth: 1,
            borderColor: '#EADFCF',
            borderRadius: radius.md,
            paddingVertical: 10,
            paddingHorizontal: 14,
            marginBottom: space.md,
          }}
        >
          <Icon name="users" size={16} color={colors.saddle} />
          <View accessibilityLabel="Group members" style={{ flex: 1 }}>
            <Small>
              <Text style={{ fontFamily: fonts.sansBold, color: colors.ink }}>Yard team: </Text>
              {names(team) || 'No one yet'}
            </Small>
          </View>
        </Row>
      }
      empty={`Everyone with a horse in ${barn} sees this, with the yard team. Say hello.`}
    />
  );
}

/** With a mouse and keyboard, Enter sends (Shift and Enter for a new line). On a phone the return key starts a new line. */
const ENTER_SENDS =
  Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const GROW = Platform.OS === 'web' ? ({ fieldSizing: 'content', resize: 'none' } as object) : null;

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const dayOf = (iso: string) => toISODate(new Date(iso));

/** Message bubbles by day, and a box to write in. With `names`, others' messages say who wrote them (for group chats). */
function ChatView({
  messages,
  onSend,
  empty,
  names,
  top,
}: {
  /** Stays above the messages: who's in the chat, or whose horses it's about. */
  top?: React.ReactNode;
  messages: Message[];
  onSend: (body: string) => void;
  empty: string;
  names?: boolean;
}) {
  const { db } = useStore();
  const me = useMe();
  const wide = useWide();
  const column = useColumn();
  const side = wide ? 40 : space.lg;
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const ready = !!text.trim();

  const send = () => {
    const body = text.trim();
    if (!body) return;
    onSend(body);
    setText('');
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  // Messages one after another from the same person, a few minutes apart, read as one.
  const follows = (a: Message | undefined, b: Message) =>
    !!a &&
    a.fromId === b.fromId &&
    !!a.broadcast === !!b.broadcast &&
    dayOf(a.at) === dayOf(b.at) &&
    new Date(b.at).getTime() - new Date(a.at).getTime() < 10 * 60_000;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      {!!top && (
        <View style={{ paddingHorizontal: side }}>
          <View style={column}>{top}</View>
        </View>
      )}
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: side, paddingBottom: space.md }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[column, { flexGrow: 1, justifyContent: 'flex-end' }]}>
          {messages.length === 0 && (
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <Empty icon="message-circle" text={empty} />
            </View>
          )}
          {messages.map((m, i) => {
            const mine = m.fromId === me.id;
            const author = db.users.find((u) => u.id === m.fromId);
            const team = author?.role === 'yard' || author?.role === 'staff';
            const before = messages[i - 1];
            const after = messages[i + 1];
            const newDay = !before || dayOf(before.at) !== dayOf(m.at);
            const joined = follows(before, m);
            const last = !after || !follows(m, after);
            return (
              <React.Fragment key={m.id}>
                {newDay && (
                  <Text
                    style={{
                      alignSelf: 'center',
                      marginTop: i ? space.xl : space.sm,
                      marginBottom: space.md,
                      fontFamily: fonts.sansMedium,
                      fontSize: 12,
                      color: colors.muted,
                    }}
                  >
                    {relativeDay(dayOf(m.at)) === formatDate(dayOf(m.at)) ? formatDate(dayOf(m.at)) : relativeDay(dayOf(m.at))}
                  </Text>
                )}
                <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: newDay ? 0 : joined ? 3 : space.md }}>
                  {names && !mine && !joined && (
                    <Text
                      style={{
                        fontFamily: fonts.sansBold,
                        fontSize: 12.5,
                        color: team ? colors.saddle : colors.forest,
                        marginBottom: 3,
                        marginLeft: 4,
                      }}
                    >
                      {author?.name ?? 'Former member'}
                      {team ? ' · Yard team' : ''}
                    </Text>
                  )}
                  <View
                    style={{
                      maxWidth: '82%',
                      backgroundColor: mine ? colors.forest : colors.paper,
                      borderColor: '#EADFCF',
                      borderWidth: mine ? 0 : 1,
                      borderRadius: 18,
                      borderBottomRightRadius: mine && last ? 5 : 18,
                      borderBottomLeftRadius: !mine && last ? 5 : 18,
                      paddingVertical: 9,
                      paddingHorizontal: 14,
                      boxShadow: mine ? undefined : shadow.card,
                    }}
                  >
                    {m.broadcast && (
                      <Text
                        style={{
                          fontFamily: fonts.sansBold,
                          fontSize: 12,
                          lineHeight: 18,
                          color: mine ? colors.cream : colors.saddle,
                          opacity: mine ? 0.8 : 1,
                        }}
                      >
                        {mine ? 'Sent to several people' : 'From the yard, to several people'}
                      </Text>
                    )}
                    <Text
                      selectable
                      style={{
                        fontFamily: fonts.sans,
                        fontSize: 15.5,
                        lineHeight: 22,
                        color: mine ? colors.cream : colors.ink,
                      }}
                    >
                      {m.body}
                    </Text>
                  </View>
                  {last && (
                    <Small style={{ marginTop: 4, marginHorizontal: 4, fontSize: 12, lineHeight: 16 }}>{timeOf(m.at)}</Small>
                  )}
                </View>
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>
      <View
        style={{
          paddingHorizontal: wide ? side : space.md,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: colors.oat,
          backgroundColor: colors.paper,
        }}
      >
        <View style={[column, { flexDirection: 'row', alignItems: 'flex-end', gap: 10 }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Write a message"
            accessibilityLabel="Write a message"
            placeholderTextColor={colors.hint}
            multiline
            rows={1}
            onKeyPress={(e) => {
              const key = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
              if (!ENTER_SENDS || key.key !== 'Enter' || key.shiftKey || key.isComposing) return;
              e.preventDefault();
              send();
            }}
            style={[
              {
                flex: 1,
                fontFamily: fonts.sans,
                // Smaller than 16 and an iPhone zooms the page in.
                fontSize: 16,
                lineHeight: 22,
                color: colors.ink,
                backgroundColor: colors.linen,
                borderWidth: 1,
                borderColor: colors.stone,
                borderRadius: 22,
                paddingHorizontal: 16,
                paddingVertical: 10,
                minHeight: 44,
                maxHeight: 140,
              },
              noOutline,
              GROW,
            ]}
          />
          <Pressable
            onPress={send}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={({ pressed, hovered }: Press) => [
              {
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: ready ? colors.forest : colors.oat,
              },
              eased,
              ready && hovered && { opacity: 0.9 },
              pressed && pressedStyle,
            ]}
          >
            <Icon name="arrow-up" size={21} color={ready ? colors.cream : colors.muted} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
