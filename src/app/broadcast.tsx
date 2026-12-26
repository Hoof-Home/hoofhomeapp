import { Stack } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Checkbox,
  Chips,
  Empty,
  Field,
  Icon,
  Row,
  Screen,
  SearchBox,
  Small,
  Toggle,
  matches,
} from '@/components/ui';
import { on } from '@/data/features';
import { barnOwners } from '@/data/groups';
import { goBack } from '@/data/nav';
import { useMe, useStore } from '@/data/store';
import { barnsOf, horseNames, today, uid } from '@/data/util';
import { colors, space } from '@/theme';

const EVERYONE = 'Everyone';
const CHOOSE = 'Choose people';

/** Yard owner messages every livery at once, one barn, or a chosen few. */
function Broadcast() {
  const { db, mutate } = useStore();
  const me = useMe();
  const owners = db.users.filter((u) => u.role === 'owner').sort((a, b) => a.name.localeCompare(b.name));
  const barns = barnsOf(db).filter((b) => barnOwners(db, b).length);
  const [who, setWho] = useState(EVERYONE);
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [body, setBody] = useState('');
  const [post, setPost] = useState(false);

  const to = who === EVERYONE ? owners.map((o) => o.id) : who === CHOOSE ? picked : barnOwners(db, who).map((o) => o.id);
  const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const canSend = !!body.trim() && to.length > 0;

  const send = () => {
    if (!canSend) return;
    const text = body.trim();
    const now = new Date().toISOString();
    mutate((d) => {
      for (const ownerId of to) {
        let t = d.threads.find((x) => x.ownerId === ownerId);
        if (!t) {
          t = { id: uid('th'), ownerId, messages: [], lastReadByOwner: '', lastReadByYard: now };
          d.threads.push(t);
        }
        t.messages.push({ id: uid('m'), fromId: me.id, body: text, at: now, broadcast: to.length > 1 });
        t.lastReadByYard = now;
      }
      if (post) d.updates.push({ id: uid('up'), title: 'From the yard', body: text, date: today(), pinned: true });
    });
    goBack();
    toast(`Sent to ${people(to.length)}`);
  };

  if (!owners.length)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Message everyone' }} />
        <Empty icon="users" text="Once your horse owners join, you can message them all from here." />
      </Screen>
    );

  return (
    <>
      <Stack.Screen options={{ title: 'Message everyone' }} />
      <Screen footer={<Button icon="send" label={`Send to ${people(to.length)}`} onPress={send} disabled={!canSend} />}>
        <Chips
          label="Who to?"
          options={[EVERYONE, ...(barns.length > 1 ? barns : []), ...(owners.length > 1 ? [CHOOSE] : [])]}
          value={who}
          onChange={setWho}
        />
        {who === CHOOSE && (
          <Card style={{ marginBottom: space.lg, paddingVertical: 10 }}>
            {owners.length > 8 && <SearchBox value={q} onChange={setQ} placeholder="Find a person or a horse" />}
            {owners
              .filter((o) => matches(q, o.name, horseNames(db, o.id)))
              .map((o) => (
                <Checkbox
                  key={o.id}
                  label={[o.name, horseNames(db, o.id)].filter(Boolean).join(' · ')}
                  value={picked.includes(o.id)}
                  onChange={(v) => setPicked((t) => (v ? [...t, o.id] : t.filter((x) => x !== o.id)))}
                />
              ))}
          </Card>
        )}
        <Field
          label="Message"
          multiline
          value={body}
          onChangeText={setBody}
          placeholder="e.g. The farrier is in on Thursday from 9am. Please leave passports in the tack room."
        />
        <Row gap={8} style={{ alignItems: 'flex-start', marginTop: -6, marginBottom: space.lg }}>
          <Icon name="lock" size={14} color={colors.muted} />
          <Small style={{ flex: 1 }}>Each person gets it in their own chat with you, so replies stay private.</Small>
        </Row>
        {on(db, 'noticeboard') && <Toggle label="Pin it to the noticeboard too" value={post} onChange={setPost} />}
      </Screen>
    </>
  );
}

export default only(['yard'], Broadcast, 'messages');
