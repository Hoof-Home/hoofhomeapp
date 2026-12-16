import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, type ScrollViewInstance, Text, TextInput, View } from 'react-native';

import { useMe, useStore } from '@/data/store';
import { groupMembers, groupOf, markGroupRead, postToGroup } from '@/data/groups';
import type { Message, Thread } from '@/data/types';
import { formatTime, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

import { IconButton, Pill, Small } from './ui';

/** One conversation between the yard and a horse owner. */
export function ThreadView({ ownerId }: { ownerId: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const thread = db.threads.find((t) => t.ownerId === ownerId);
  const viewer = me.role === 'yard' ? 'lastReadByYard' : 'lastReadByOwner';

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
      empty={
        me.role === 'yard' ? 'Start the conversation.' : 'Send the yard team a message — feed changes, rug requests, anything.'
      }
    />
  );
}

/** A barn's group chat: the yard team and the owners of the horses in that barn. */
export function GroupView({ barn }: { barn: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const group = groupOf(db, barn);
  const { team, owners } = groupMembers(db, barn);
  const names = (us: typeof team) => us.map((u) => (u.id === me.id ? 'You' : u.name)).join(', ');
  const markRead = useCallback(() => mutate((d) => markGroupRead(d, barn, me.id)), [mutate, barn, me.id]);
  useFocusEffect(markRead);
  return (
    <ChatView
      messages={group?.messages ?? []}
      onSend={(body) => mutate((d) => postToGroup(d, barn, me.id, body))}
      names
      header={
        <View
          accessibilityLabel="Group members"
          style={{ backgroundColor: colors.linen, borderRadius: radius.md, padding: space.md, gap: 6, marginBottom: space.sm }}
        >
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 1.4, color: colors.saddle }}>
            IN THIS GROUP
          </Text>
          <Small>
            <Text style={{ fontFamily: fonts.sansBold, color: colors.ink }}>Yard team: </Text>
            {names(team) || 'No one yet'}
          </Small>
          <Small>
            <Text style={{ fontFamily: fonts.sansBold, color: colors.ink }}>Horse owners: </Text>
            {owners.length ? names(owners) : `None yet. Owners join when one of their horses moves into ${barn}.`}
          </Small>
        </View>
      }
      empty={`Everyone with a horse in ${barn} sees this, with the yard team. Say hello.`}
    />
  );
}

/** Message bubbles and a box to write in. With `names`, others' messages say who wrote them (for group chats). */
function ChatView({
  messages,
  onSend,
  empty,
  names,
  header,
}: {
  header?: React.ReactNode;
  messages: Message[];
  onSend: (body: string) => void;
  empty: string;
  names?: boolean;
}) {
  const { db } = useStore();
  const me = useMe();
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    onSend(body);
    setText('');
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.lg, gap: space.sm, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {header}
        {messages.length === 0 && <Small style={{ textAlign: 'center', marginTop: space.xl }}>{empty}</Small>}
        {messages.map((m) => {
          const mine = m.fromId === me.id;
          const author = db.users.find((u) => u.id === m.fromId);
          const team = author?.role === 'yard' || author?.role === 'staff';
          return (
            <View key={m.id} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
              <View
                style={{
                  maxWidth: '82%',
                  backgroundColor: mine ? colors.forest : colors.paper,
                  borderColor: colors.stone,
                  borderWidth: mine ? 0 : 0.5,
                  borderRadius: radius.md,
                  borderBottomRightRadius: mine ? 4 : radius.md,
                  borderBottomLeftRadius: mine ? radius.md : 4,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                }}
              >
                {names && !mine && (
                  <Text
                    style={{
                      fontFamily: fonts.sansBold,
                      fontSize: 12,
                      color: team ? colors.saddle : colors.forest,
                      marginBottom: 2,
                    }}
                  >
                    {author?.name ?? 'Former member'}
                    {team ? ' · Yard team' : ''}
                  </Text>
                )}
                {m.broadcast && (
                  <View style={{ marginBottom: 6 }}>
                    <Pill tone={mine ? 'moss' : 'saddle'} icon="radio" label="To all liveries" />
                  </View>
                )}
                <Text style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 21, color: mine ? colors.cream : colors.ink }}>
                  {m.body}
                </Text>
              </View>
              <Small style={{ marginTop: 3, fontSize: 11 }}>
                {mine ? 'You' : author?.name.split(' ')[0]} · {formatTime(m.at)}
              </Small>
            </View>
          );
        })}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: space.sm,
          padding: space.md,
          borderTopWidth: 0.5,
          borderTopColor: colors.stone,
          backgroundColor: colors.paper,
        }}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Write a message…"
          placeholderTextColor={colors.faint}
          multiline
          onSubmitEditing={send}
          style={{
            flex: 1,
            fontFamily: fonts.sans,
            fontSize: 15,
            color: colors.ink,
            backgroundColor: colors.linen,
            borderRadius: radius.lg,
            paddingHorizontal: space.lg,
            paddingVertical: 10,
            maxHeight: 120,
          }}
        />
        <IconButton name="send" label="Send" onPress={send} />
      </View>
    </KeyboardAvoidingView>
  );
}
