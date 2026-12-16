import { Tip } from '@/components/help';
import { router } from 'expo-router';
import React, { useState } from 'react';

import { HorseCard } from '@/components/shared';
import { Button, Empty, Screen, SearchBox, Small, matches } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { space } from '@/theme';

export default function MyHorses() {
  const { db } = useStore();
  const me = useMe();
  const [q, setQ] = useState('');
  const mine = db.horses.filter((h) => h.ownerId === me.id);
  const horses = mine.filter((h) => matches(q, h.name, h.stableName));
  return (
    <Screen>
      <Tip screen="horses" />
      {mine.length > 1 && <SearchBox value={q} onChange={setQ} />}
      {mine.length === 0 && <Empty icon="heart" text="Add your first horse to get started." />}
      {mine.length > 0 && !horses.length && <Small style={{ marginBottom: space.md }}>No horses match “{q.trim()}”.</Small>}
      {horses.map((h) => (
        <HorseCard key={h.id} horse={h} db={db} />
      ))}
      <Button icon="plus" label={mine.length ? 'Add another horse' : 'Add a horse'} onPress={() => router.push('/setup/horse?fresh=1')} />
    </Screen>
  );
}
