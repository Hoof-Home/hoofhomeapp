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

/** The notifications bell, with how many are unread. On the home screens and in the header of every other page. */
export function NotificationBell({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`Notifications, ${count} unread`}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      <Feather name="bell" size={18} color={colors.forestSoft} />
      {count > 0 && (
        <View
          style={{
            position: 'absolute',
            top: -6,
            right: -8,
            minWidth: 17,
            height: 17,
            paddingHorizontal: 4,
            borderRadius: 9,
            backgroundColor: colors.saddle,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 10, color: colors.cream }}>{count > 99 ? '99+' : count}</Text>
        </View>
      )}
    </Pressable>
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
  const { me, db } = useStore();
  // Notifications and settings, from every page once signed in (except on those pages themselves).
  const settings = !!me && route.name !== 'profile';
  const bell = !!me && route.name !== 'notifications';
  const unread = me ? db.notifications.filter((n) => n.userId === me.id && !n.read).length : 0;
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {bell && <NotificationBell count={unread} onPress={() => router.push('/notifications')} />}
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
