import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { AttentionList, attentionFor } from '@/components/attention';
import { only } from '@/components/guards';
import { Screen, Segmented } from '@/components/ui';
import { useMe, useStore } from '@/data/store';

/**
 * Waiting for you, in full: everything that wants somebody's attention, horse by horse or day by day. A switch at the top
 * flips between the two.
 */
function Attention() {
  const { db } = useStore();
  const me = useMe();
  const params = useLocalSearchParams<{ by?: string }>();
  const [by, setBy] = useState<'horse' | 'day'>(params.by === 'day' ? 'day' : 'horse');
  return (
    <>
      <Stack.Screen options={{ title: 'Waiting for you' }} />
      <Screen>
        {attentionFor(db, me.role).jobs > 0 && (
          <Segmented
            label="Order"
            options={[
              { key: 'day', label: 'By day' },
              { key: 'horse', label: 'By horse' },
            ]}
            value={by}
            onChange={setBy}
          />
        )}
        <AttentionList by={by} />
      </Screen>
    </>
  );
}

export default only(['yard', 'staff'], Attention);
