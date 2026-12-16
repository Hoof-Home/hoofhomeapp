import { Stack, router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { Body, Button, Eyebrow, Screen, Small, Spacer } from '@/components/ui';
import { PRIVACY, TERMS } from '@/data/policies';
import { colors, fonts, space } from '@/theme';

/** The privacy policy (/policy?doc=privacy) and terms of use (/policy?doc=terms). Open to everyone, signed in or not. */
export default function PolicyScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const p = doc === 'terms' ? TERMS : PRIVACY;
  const other = p === TERMS ? { label: 'Privacy & cookies', doc: 'privacy' } : { label: 'Terms of use', doc: 'terms' };
  return (
    <>
      <Stack.Screen options={{ title: p.title }} />
      <Screen>
        <Small>Last updated {p.updated}</Small>
        <Spacer h={space.md} />
        <Body>{p.intro}</Body>
        {p.sections.map((s) => (
          <View key={s.heading} style={{ marginTop: space.xl }}>
            <Eyebrow style={{ marginBottom: space.sm }}>{s.heading}</Eyebrow>
            {s.body.map((para, i) => (
              <Text
                key={i}
                style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: colors.ink, marginBottom: space.sm }}
              >
                {para}
              </Text>
            ))}
          </View>
        ))}
        <Spacer h={space.lg} />
        <Button
          variant="secondary"
          label={`Read our ${other.label.toLowerCase()}`}
          onPress={() => router.replace({ pathname: '/policy', params: { doc: other.doc } })}
        />
        <Spacer h={90} />
      </Screen>
    </>
  );
}
