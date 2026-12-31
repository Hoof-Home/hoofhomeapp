import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack } from '@/data/nav';
import { SHOWS_PRICE, priceWords } from '@/data/plan';
import { colors, fonts, lining, space } from '@/theme';

import { BrandMark } from './AppHeader';
import { Arches, Doorway, Rail } from './Hall';
import { Body, Icon, IconButton, Row, level } from './ui';
import { useBarColour, usePageTitle } from './usePageTitle';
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
  const { width } = useWindowDimensions();
  // Every title on one line, down to the smallest phones, with the arches to the right of it.
  const small = width < 375;
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  usePageTitle(title);
  useBarColour(colors.forest, focused && !wide);
  const chevron = back && (
    <View style={{ marginLeft: -12 }}>
      <IconButton name="chevron-left" size={26} label="Back" color={wide ? colors.ink : colors.cream} onPress={() => goBack()} />
    </View>
  );
  const heading = (
    <Text
      accessibilityRole="header"
      {...level(1)}
      style={[
        { fontFamily: fonts.serif },
        wide
          ? { flex: 1, fontSize: 36, lineHeight: 46, color: colors.ink }
          : { fontSize: small ? 29 : 33, lineHeight: 42, color: colors.cream },
        lining,
      ]}
    >
      {title}
    </Text>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: wide ? colors.linen : colors.forest }}>
      {focused && !wide && <StatusBar style="light" />}
      {wide && <BrandPanel points={points} />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: wide ? 'center' : 'flex-start' }}
        >
          {!wide && (
            // The same dark green top as the home pages, so coming in feels like one place.
            <View
              style={{
                backgroundColor: colors.forest,
                overflow: 'hidden',
                paddingTop: insets.top + 8,
                paddingBottom: 26,
                paddingHorizontal: space.lg,
              }}
            >
              <Arches
                width={150}
                height={126}
                rings={4}
                strength={0.3}
                style={{ left: Math.max(small ? 300 : 340, width - 102) }}
              />
              <Rail />
              <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center' }}>
                <Row gap={4} style={{ minHeight: 46, marginBottom: 18 }}>
                  {chevron}
                  <BrandMark dark />
                </Row>
                {heading}
                {!!note && <Body style={{ color: colors.cream, opacity: 0.9, marginTop: 4, maxWidth: 300 }}>{note}</Body>}
              </View>
            </View>
          )}
          <View
            style={{
              flexGrow: wide ? 0 : 1,
              backgroundColor: colors.linen,
              paddingTop: wide ? 48 : 26,
              paddingBottom: insets.bottom + 48,
              paddingHorizontal: wide ? 48 : space.lg,
            }}
          >
            <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center' }}>
              {wide && (
                <>
                  <Row gap={2} style={{ minHeight: 46, marginBottom: note ? 6 : 22 }}>
                    {chevron}
                    {heading}
                  </Row>
                  {!!note && (
                    <Body muted style={{ marginBottom: 24 }}>
                      {note}
                    </Body>
                  )}
                </>
              )}
              {children}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** The other half of a wide screen: what it is and why, through the logo's own doorway. */
function BrandPanel({ points }: { points?: readonly string[] }) {
  const { width, height } = useWindowDimensions();
  const panel = Math.min(620, Math.round(width * 0.42));
  const price = priceWords();
  const lines = points ?? [
    'Horse care, requests, the diary, messages and livery bills in one place',
    'Horse owners add their own horses, so you don’t have to type a thing',
    ...(SHOWS_PRICE ? [`${price.title}. ${price.text}`] : []),
  ];
  return (
    <View style={{ width: panel, backgroundColor: colors.forest, overflow: 'hidden', alignItems: 'center' }}>
      <Doorway width={panel - 104} style={{ flex: 1, marginTop: Math.max(64, Math.min(120, (height - 620) / 2)) }}>
        <View style={{ alignItems: 'center', paddingTop: 60, paddingHorizontal: 38 }}>
          <Image source={require('../../assets/mark-cream.png')} style={{ width: 52, height: 52 }} resizeMode="contain" />
          <Text
            style={{
              fontFamily: fonts.sansMedium,
              letterSpacing: 4,
              fontSize: 13,
              color: colors.cream,
              marginTop: 14,
              marginRight: -4,
            }}
          >
            HOOF & HOME
          </Text>
          <Text
            style={[
              { fontFamily: fonts.serif, fontSize: 34, lineHeight: 43, color: colors.cream, textAlign: 'center', marginTop: 34 },
              lining,
            ]}
          >
            The whole yard,{'\n'}
            <Text style={{ fontFamily: fonts.serifItalic, color: colors.brassPale }}>in one place.</Text>
          </Text>
          <View style={{ gap: 14, marginTop: 28, maxWidth: 360 }}>
            {lines.map((l) => (
              <Row key={l} gap={12} style={{ alignItems: 'flex-start' }}>
                <View style={{ paddingTop: 2 }}>
                  <Icon name="check" size={18} color={colors.brassPale} />
                </View>
                <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14.5, lineHeight: 23, color: colors.cream }}>{l}</Text>
              </Row>
            ))}
          </View>
        </View>
      </Doorway>
    </View>
  );
}
