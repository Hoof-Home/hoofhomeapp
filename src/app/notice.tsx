import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import { toast } from '@/components/Toast';
import { Button, Field, Screen, Toggle } from '@/components/ui';
import { goBack } from '@/data/nav';
import { useStore } from '@/data/store';
import { today, uid } from '@/data/util';

/** Post an update to the yard noticeboard, or edit one (?id=). It shows on the noticeboard page and in the ticker on everyone's Today. */
function Notice() {
  const { db, mutate } = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = id ? db.updates.find((u) => u.id === id) : undefined;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [pinned, setPinned] = useState(existing?.pinned ?? false);

  const save = () => {
    if (!title.trim()) return;
    mutate((d) => {
      const u = existing && d.updates.find((x) => x.id === existing.id);
      if (u) {
        u.title = title.trim();
        u.body = body.trim();
        u.pinned = pinned;
        u.edited = today();
      } else {
        d.updates.push({ id: uid('up'), title: title.trim(), body: body.trim(), date: today(), pinned });
      }
    });
    goBack('/noticeboard');
    toast(existing ? 'Saved' : 'On the noticeboard');
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Change notice' : 'Post a notice' }} />
      <Screen footer={<Button label={existing ? 'Save changes' : 'Post it'} onPress={save} disabled={!title.trim()} />}>
        <Field
          label="Headline"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Winter turnout starts Monday"
          autoFocus={!existing}
        />
        <Field label="Details" optional multiline value={body} onChangeText={setBody} placeholder="What everyone needs to know" />
        <Toggle label="Pin to the top" value={pinned} onChange={setPinned} hint="Stays above the others until you unpin it." />
      </Screen>
    </>
  );
}

export default only(['yard', 'staff'], Notice, 'noticeboard');
