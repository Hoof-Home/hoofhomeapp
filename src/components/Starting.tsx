import React from 'react';
import { ActivityIndicator, Image, View } from 'react-native';

import { colors } from '@/theme';

/** While the app gets ready. On the web, public/index.html draws the same thing before any of the app has arrived. */
export function Starting() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, backgroundColor: colors.linen }}>
      <Image source={require('../../assets/mark-forest.png')} style={{ width: 64, height: 64 }} resizeMode="contain" />
      <ActivityIndicator color={colors.forest} accessibilityLabel="Opening Hoof & Home" />
    </View>
  );
}
