import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useStore } from '@/data/store';
import { colors, fonts, space } from '@/theme';

import { Icon } from './ui';

/** Says when a change couldn't be saved to the server (no signal out by the fields, say), so nobody relies on it having gone. */
export function SaveProblem() {
  const { syncProblem, clearSyncProblem } = useStore();
  if (!syncProblem) return null;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.rose,
        paddingLeft: space.lg,
        paddingRight: 6,
        minHeight: 48,
        paddingVertical: 6,
      }}
    >
      <Icon name="wifi-off" size={17} color={colors.white} />
      <Text style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 13.5, lineHeight: 19, color: colors.white }}>
        {syncProblem} Please make the change again.
      </Text>
      <Pressable
        onPress={clearSyncProblem}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 13.5, color: colors.white }}>OK</Text>
      </Pressable>
    </View>
  );
}
