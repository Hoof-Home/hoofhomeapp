import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text } from 'react-native';

import { analyticsOnWeb, openCookieSettings } from '@/lib/analytics';
import { colors, fonts, space } from '@/theme';
import { Row } from './ui';

/** Links to the privacy policy and terms of use, for the bottom of the welcome page, sign-up and Help. */
export function PolicyLinks({ center = true }: { center?: boolean }) {
  const link = (label: string, doc: 'privacy' | 'terms' | 'cookies') => (
    <Pressable
      accessibilityRole="link"
      onPress={() => (doc === 'cookies' ? openCookieSettings() : router.push({ pathname: '/policy', params: { doc } }))}
      hitSlop={8}
    >
      <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13, color: colors.forest, textDecorationLine: 'underline' }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <Row gap={space.lg} style={{ justifyContent: center ? 'center' : 'flex-start', flexWrap: 'wrap', marginVertical: space.md }}>
      {link('Privacy & cookies', 'privacy')}
      {link('Terms of use', 'terms')}
      {analyticsOnWeb && link('Cookie settings', 'cookies')}
    </Row>
  );
}
