import { Stack } from 'expo-router';
import React from 'react';

import { FeatureList } from '@/components/FeatureList';
import { only } from '@/components/guards';
import { Screen } from '@/components/ui';

/** What the yard uses, by itself, from Today. It's in the yard's settings too. */
function Features() {
  return (
    <>
      <Stack.Screen options={{ title: 'Features' }} />
      <Screen>
        <FeatureList />
      </Screen>
    </>
  );
}

export default only(['yard'], Features);
