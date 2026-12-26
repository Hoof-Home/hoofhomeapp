import { Stack } from 'expo-router';
import React from 'react';

import { only } from '@/components/guards';
import { Body, Card, Screen, Toggle } from '@/components/ui';
import { FEATURES, on } from '@/data/features';
import { useStore } from '@/data/store';
import { space } from '@/theme';

/** The yard owner chooses which parts of the app their yard uses. Owners and staff only see what's switched on. */
function Features() {
  const { db, mutate } = useStore();
  return (
    <>
      <Stack.Screen options={{ title: 'Features' }} />
      <Screen>
        <Body muted style={{ marginBottom: space.lg }}>
          Switch off what {db.yard.name} doesn’t use and it disappears for everyone. Nothing’s deleted: switch it back on and it’s
          all where you left it.
        </Body>
        {FEATURES.map((f) => (
          <Card key={f.key} style={{ marginBottom: 10, paddingTop: 14, paddingBottom: 0 }}>
            <Toggle
              label={f.title}
              hint={f.about}
              value={on(db, f.key)}
              onChange={(v) =>
                mutate((d) => {
                  d.yard.features = { ...d.yard.features, [f.key]: v };
                })
              }
            />
          </Card>
        ))}
      </Screen>
    </>
  );
}

export default only(['yard'], Features);
