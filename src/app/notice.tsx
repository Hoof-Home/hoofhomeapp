import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Button, Field, Screen, Toggle } from '@/components/ui';
import { useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { today, uid } from '@/data/util';
import { only } from '@/components/guards';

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
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit notice' : 'Yard update' }} />
      <Screen>
        <Field label="Headline" value={title} onChangeText={setTitle} placeholder="e.g. Winter turnout" />
        <Field label="Details" multiline value={body} onChangeText={setBody} />
        <Toggle label="Pin to the top" value={pinned} onChange={setPinned} />
        <Button label={existing ? 'Save changes' : 'Post update'} onPress={save} disabled={!title.trim()} />
      </Screen>
    </>
  );
}

export default only(['yard', 'staff'], Notice, 'noticeboard');
