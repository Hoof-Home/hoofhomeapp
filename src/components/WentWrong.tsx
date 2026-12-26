import { type ErrorBoundaryProps, router } from 'expo-router';
import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { colors, space } from '@/theme';

import { Body, Button, IconBadge, Title } from './ui';

/** Instead of a blank screen if a page ever breaks: what to do, in plain words, and a way out. */
export function WentWrong({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // On the web, opening the page afresh also picks up the newest version of the app.
  const again = () => (Platform.OS === 'web' ? globalThis.location.reload() : void retry());
  const start = () => {
    if (Platform.OS === 'web') return globalThis.location.assign(globalThis.location.pathname === '/' ? '/profile' : '/');
    router.replace('/');
    void retry();
  };
  return (
    <View
      accessibilityRole="alert"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, backgroundColor: colors.linen }}
    >
      <View style={{ width: '100%', maxWidth: 360, alignItems: 'center' }}>
        <IconBadge name="refresh-cw" size={56} />
        <Title style={{ textAlign: 'center', marginTop: space.lg }}>That didn’t open</Title>
        <Body muted style={{ textAlign: 'center', marginTop: space.sm, marginBottom: space.xl }}>
          Sorry about that. Everything you’ve saved is safe. Try again, or go back to the start.
        </Body>
        <Button label="Try again" onPress={again} style={{ alignSelf: 'stretch' }} />
        <Button variant="ghost" label="Go to the start" onPress={start} style={{ alignSelf: 'stretch', marginTop: space.sm }} />
      </View>
    </View>
  );
}
