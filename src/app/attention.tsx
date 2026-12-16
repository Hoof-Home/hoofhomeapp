import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { AttentionList } from '@/components/attention';
import { only } from '@/components/guards';
import { Chip, Row, Screen } from '@/components/ui';
import { space } from '@/theme';

/**
 * Needs attention, in full. From the Needs attention card it lists things horse by horse; from the To do count it lists
 * them day by day, then horse. A switch at the top flips between the two.
 */
function Attention() {
  const params = useLocalSearchParams<{ by?: string }>();
  const [by, setBy] = useState<'horse' | 'day'>(params.by === 'day' ? 'day' : 'horse');
  return (
    <>
      <Stack.Screen options={{ title: by === 'day' ? 'To do' : 'Needs attention' }} />
      <Screen>
        <Row style={{ marginBottom: space.lg }} gap={space.sm}>
          <Chip label="By horse" active={by === 'horse'} onPress={() => setBy('horse')} />
          <Chip label="By day" active={by === 'day'} onPress={() => setBy('day')} />
        </Row>
        <AttentionList by={by} />
      </Screen>
    </>
  );
}

export default only(['yard', 'staff'], Attention);
