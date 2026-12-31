import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Tip } from '@/components/help';
import { HorsePortraits } from '@/components/shared';
import { Button, Empty, Screen, SearchBox, Small, matches } from '@/components/ui';
import { useWide } from '@/components/useWide';
import { useMe, useStore } from '@/data/store';
import { space } from '@/theme';

/** A horse owner's own horses. */
export default function MyHorses() {
  const { db } = useStore();
  const me = useMe();
  const wide = useWide();
  const [q, setQ] = useState('');
  const mine = db.horses.filter((h) => h.ownerId === me.id);
  const horses = mine.filter((h) => matches(q, h.name, h.stableName));
  const add = () => router.push('/setup/horse?fresh=1');
  return (
    <Screen roomy>
      <Tip screen="horses" />
      {mine.length > 4 && <SearchBox value={q} onChange={setQ} />}
      {mine.length > 0 && !horses.length && <Small style={{ marginBottom: space.md }}>No horses match “{q.trim()}”.</Small>}
      {mine.length ? (
        <>
          <View style={{ paddingTop: space.lg, marginBottom: space.xxxl }}>
            <HorsePortraits horses={horses} db={db} />
          </View>
          <Button
            variant="secondary"
            icon="plus"
            label="Add another horse"
            onPress={add}
            style={{ alignSelf: wide ? 'flex-start' : 'center', minWidth: 260 }}
          />
        </>
      ) : (
        <Empty
          icon="horse"
          title="Add your horse"
          text="Feeding, rugs, turnout and passport in one place, so the yard always knows what to do."
          action={{ label: 'Add your horse', icon: 'plus', onPress: add }}
        />
      )}
    </Screen>
  );
}
