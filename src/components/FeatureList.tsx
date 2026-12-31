import React from 'react';
import { View } from 'react-native';

import { FEATURES, on } from '@/data/features';
import { useStore } from '@/data/store';
import { colors, space } from '@/theme';

import { Body, Card, Toggle } from './ui';

/** The yard owner chooses which parts of the app their yard uses. Owners and staff only see what's switched on. */
export function FeatureList() {
  const { db, mutate } = useStore();
  return (
    <>
      <Body muted style={{ marginBottom: space.xl }}>
        Switch off what {db.yard.name} doesn’t use and it disappears for everyone. Nothing’s deleted: switch it back on and it’s
        all where you left it.
      </Body>
      <Card list>
        {FEATURES.map((f, i) => (
          <View key={f.key} style={{ paddingTop: 15, paddingBottom: 3, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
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
          </View>
        ))}
      </Card>
    </>
  );
}
