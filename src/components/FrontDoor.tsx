import React from 'react';
import { Image, ImageBackground, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack } from '@/data/nav';
import { SHOWS_PRICE, priceWords } from '@/data/plan';
import { colors, fonts, lining, space } from '@/theme';

import { BrandMark } from './AppHeader';
import { Body, Icon, IconButton, Row, level } from './ui';
import { usePageTitle } from './usePageTitle';
import { useWide } from './useWide';

/**
 * The pages for getting in: making an account, logging in and joining a yard. The form goes down the middle, and on a
 * wide screen the brand fills the other half.
 */
export function FrontDoor({
  title,
  note,
  back = true,
  points,
  children,
}: {
  title: string;
  note?: string;
  /** Nothing to go back to: someone with an account and no yard yet. */
  back?: boolean;
  /** What to say beside the form on a wide screen. */
  points?: readonly string[];
  children: React.ReactNode;
}) {
  const wide = useWide();
  const insets = useSafeAreaInsets();
  usePageTitle(title);
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.linen }}>
      {wide && <BrandPanel points={points} />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: wide ? 'center' : 'flex-start',
            paddingTop: insets.top + (wide ? 48 : 6),
            paddingBottom: insets.bottom + 48,
            paddingHorizontal: wide ? 48 : space.lg,
          }}
        >
          <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center' }}>
            {!wide && (
              <Row style={{ minHeight: 44 }}>
                <BrandMark />
              </Row>
            )}
            <Row gap={2} style={{ minHeight: 42, marginBottom: note ? 6 : 20 }}>
              {back && (
                <View style={{ marginLeft: -12 }}>
                  <IconButton name="chevron-left" size={26} label="Back" onPress={() => goBack()} />
                </View>
              )}
              <Text
                accessibilityRole="header"
                {...level(1)}
                style={[
                  { flex: 1, fontFamily: fonts.serif, fontSize: wide ? 32 : 26, lineHeight: wide ? 42 : 34, color: colors.ink },
                  lining,
                ]}
              >
                {title}
              </Text>
            </Row>
            {!!note && (
              <Body muted style={{ marginBottom: 22 }}>
                {note}
              </Body>
            )}
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function BrandPanel({ points }: { points?: readonly string[] }) {
  const price = priceWords();
  const lines = points ?? [
    'Horse care, requests, the diary, messages and livery bills in one place',
    'Horse owners add their own horses, so you don’t have to type a thing',
    ...(SHOWS_PRICE ? [`${price.title}. ${price.text}`] : []),
  ];
  return (
    <ImageBackground
      source={require('../../assets/arch-pattern.png')}
      resizeMode="cover"
      imageStyle={{ opacity: 0.055, width: '100%', height: '100%' }}
      style={{
        width: '42%',
        maxWidth: 620,
        backgroundColor: colors.forest,
        overflow: 'hidden',
        padding: 56,
        justifyContent: 'center',
      }}
    >
      <Image
        source={require('../../assets/logo-cream.png')}
        style={{ width: 230, height: 230 * (429 / 900), marginBottom: 48 }}
        resizeMode="contain"
        accessibilityLabel="Hoof & Home"
      />
      <View style={{ gap: 18, maxWidth: 400 }}>
        {lines.map((l) => (
          <Row key={l} gap={14} style={{ alignItems: 'flex-start' }}>
            <View style={{ paddingTop: 3 }}>
              <Icon name="check" size={18} color={colors.taupe} />
            </View>
            <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 16, lineHeight: 25, color: colors.cream }}>{l}</Text>
          </Row>
        ))}
      </View>
    </ImageBackground>
  );
}
