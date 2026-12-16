import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack } from '@/data/nav';
import { useStore } from '@/data/store';
import { colors, fonts, space } from '@/theme';
import { StoredImage } from '@/components/StoredImage';

/** The Hoof & Home mark and name, as on the home screens; or the yard's own logo and name, if it has added one. */
export function BrandMark() {
  const { me, db } = useStore();
  const logo = me ? db.yard.brand?.logo : undefined;
  if (logo)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <StoredImage
          uri={logo}
          style={{ width: 30, height: 30, borderRadius: 6 }}
          resizeMode="contain"
          accessibilityLabel={`${db.yard.name} logo`}
        />
        <Text
          numberOfLines={1}
          style={{ flexShrink: 1, fontFamily: fonts.sansMedium, letterSpacing: 3, fontSize: 13, color: colors.forest }}
        >
          {db.yard.name.toUpperCase()}
        </Text>
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Image source={require('../../assets/mark-forest.png')} style={{ width: 26, height: 26 }} resizeMode="contain" />
      <Text style={{ fontFamily: fonts.sansMedium, letterSpacing: 4, fontSize: 13, color: colors.forest }}>HOOF & HOME</Text>
    </View>
  );
}

type HeaderProps = {
  options: {
    title?: string;
    headerRight?: (p: { tintColor?: string; canGoBack: boolean }) => React.ReactNode;
  };
  route: { name: string };
  back?: unknown;
};

/**
 * The header on every page but the home screens: the brand along the top, then a back button (when there's
 * somewhere to go back to), the page title and any button the page adds on the right.
 */
export function AppHeader({ options, route, back }: HeaderProps) {
  const insets = useSafeAreaInsets();
  const { me } = useStore();
  // Settings, from every page once signed in (the settings page itself doesn't need it).
  const settings = !!me && route.name !== 'profile';
  const title = options.title ?? route.name;
  return (
    <View
      style={{
        backgroundColor: colors.linen,
        paddingTop: insets.top + space.md,
        paddingHorizontal: space.lg,
        paddingBottom: space.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <BrandMark />
        {settings && (
          <Pressable
            onPress={() => router.push('/profile')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={({ pressed }) => pressed && { opacity: 0.6 }}
          >
            <Feather name="settings" size={18} color={colors.forestSoft} />
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, minHeight: 36, gap: space.sm }}>
        {!!back && (
          <Pressable
            onPress={goBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [{ marginLeft: -6, padding: 2 }, pressed && { opacity: 0.6 }]}
          >
            <Feather name="chevron-left" size={26} color={colors.forest} />
          </Pressable>
        )}
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          style={{ flex: 1, fontFamily: fonts.serif, fontSize: 22, color: colors.ink }}
        >
          {title}
        </Text>
        {options.headerRight?.({ tintColor: colors.forest, canGoBack: !!back })}
      </View>
    </View>
  );
}
