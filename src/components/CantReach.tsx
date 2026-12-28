import React, { useState } from 'react';
import { View } from 'react-native';

import { useStore } from '@/data/store';
import { colors, space } from '@/theme';

import { Body, Button, IconBadge, Title } from './ui';

/** Signed in, with no signal and nothing kept on this device to show: it says so, and keeps trying. */
export function CantReach() {
  const { tryAgain, signOut } = useStore();
  const [trying, setTrying] = useState(false);
  return (
    <View
      accessibilityRole="alert"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, backgroundColor: colors.linen }}
    >
      <View style={{ width: '100%', maxWidth: 360, alignItems: 'center' }}>
        <IconBadge name="wifi-off" size={56} />
        <Title style={{ textAlign: 'center', marginTop: space.lg }}>No signal</Title>
        <Body muted style={{ textAlign: 'center', marginTop: space.sm, marginBottom: space.xl }}>
          Hoof & Home can’t be reached from here just now. Your yard will open by itself as soon as it can.
        </Body>
        <Button
          label={trying ? 'Trying…' : 'Try again'}
          busy={trying}
          onPress={() => {
            setTrying(true);
            setTimeout(() => setTrying(false), 3000);
            tryAgain();
          }}
          style={{ alignSelf: 'stretch' }}
        />
        <Button variant="ghost" label="Log out" onPress={signOut} style={{ alignSelf: 'stretch', marginTop: space.sm }} />
      </View>
    </View>
  );
}
