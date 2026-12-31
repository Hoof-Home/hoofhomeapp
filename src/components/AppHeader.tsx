import React from 'react';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, Pressable, Text, type TextStyle, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack, upFrom } from '@/data/nav';
import { toldTo } from '@/data/notify';
import { useStore } from '@/data/store';
import { colors, fonts, lining, space } from '@/theme';
import { StoredImage } from '@/components/StoredImage';
import { Icon, type IconName } from './Icon';
import { type Press, eased } from './press';
import { useBarColour, usePageTitle } from './usePageTitle';
import { useWide } from './useWide';

/** Behind a round button with a mouse over it. */
const over = (dark?: boolean) => ({ backgroundColor: dark ? 'rgba(245, 231, 214, 0.12)' : 'rgba(122, 74, 52, 0.08)' });

/**
 * The Hoof & Home mark and name, at the top of the home pages and the menu on a computer; or the yard's own logo and name,
 * if it has added one. `dark` is for on top of the dark green.
 */
export function BrandMark({ large, dark }: { large?: boolean; dark?: boolean }) {
  const { me, db } = useStore();
  const logo = me ? db.yard.brand?.logo : undefined;
  const size = large ? 34 : 28;
  const color = dark ? colors.cream : colors.forest;
  if (logo)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flexShrink: 1 }}>
        {/* A yard's logo could be any colour, so it always has pale paper behind it. */}
        <View style={{ backgroundColor: colors.paper, borderRadius: 4, padding: 2 }}>
          <StoredImage
            uri={logo}
            style={{ width: size + 4, height: size + 4, borderRadius: 3 }}
            resizeMode="contain"
            accessibilityLabel={`${db.yard.name} logo`}
          />
        </View>
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.sansMedium, letterSpacing: 2.4, fontSize: 13, color }}>
          {db.yard.name.toUpperCase()}
        </Text>
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
      <Image
        source={dark ? require('../../assets/mark-cream.png') : require('../../assets/mark-forest.png')}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
      <Text style={{ fontFamily: fonts.sansMedium, letterSpacing: 3.4, fontSize: 13, color }}>HOOF & HOME</Text>
    </View>
  );
}

/** How many are waiting, on the corner of an icon. `dark` is for on top of the dark green. */
export function CountBadge({ count, dark, style }: { count: number; dark?: boolean; style?: object }) {
  if (!count) return null;
  return (
    <View
      style={[
        {
          minWidth: 18,
          height: 18,
          paddingHorizontal: 5,
          borderRadius: 9,
          backgroundColor: dark ? colors.brassPale : colors.saddle,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Text
        style={[{ fontFamily: fonts.sansBold, fontSize: 10.5, lineHeight: 14, color: dark ? colors.ink : colors.cream }, lining]}
      >
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  dark,
  children,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  dark?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={2}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed, hovered }: Press) => [
        { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
        eased,
        hovered && over(dark),
        pressed && { opacity: 0.55 },
      ]}
    >
      <Icon name={icon} size={23} color={dark ? colors.cream : colors.forest} />
      {children}
    </Pressable>
  );
}

/** Notifications (with how many are unread) and settings: on every page in the menu. */
export function HeaderButtons({ dark }: { dark?: boolean }) {
  const { me, db } = useStore();
  if (!me) return null;
  const unread = toldTo(db, me.id).filter((n) => !n.read).length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginRight: -9 }}>
      <RoundButton
        icon="bell"
        label={`Notifications, ${unread} unread`}
        dark={dark}
        onPress={() => router.push('/notifications')}
      >
        <CountBadge count={unread} dark={dark} style={{ position: 'absolute', top: 2, right: 1 }} />
      </RoundButton>
      <RoundButton icon="settings" label="Settings" dark={dark} onPress={() => router.push('/profile')} />
    </View>
  );
}

type HeaderProps = {
  options: {
    title?: string;
    /** Empty while the page's own name can be seen underneath, so it isn't there twice. */
    headerTitle?: unknown;
    /** Cream carries the dark green at the top of the page (HorseHall.tsx) on up through its header. */
    headerTintColor?: unknown;
    headerRight?: (p: { tintColor?: string; canGoBack: boolean }) => React.ReactNode;
  };
  route: { name: string };
  back?: unknown;
  /** One of the menu's own pages, which have nothing above them to go back to. */
  tab?: boolean;
};

/**
 * The top of every page but the home pages, which have a hall of their own (Hall.tsx). A page in the menu has its name, with
 * notifications and settings beside it. A page further in has a way back, its name, and any button of its own: nothing
 * else, so it's plain where you are and how to leave. On a computer notifications and settings are in the menu.
 */
export function AppHeader({ options, route, back, tab }: HeaderProps) {
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const { me } = useStore();
  const title = options.title ?? '';
  usePageTitle(title);
  // Joining a first yard comes before everything else, so there's nothing to go back to.
  const canGoBack = !tab && (!!back || route.name !== 'join' || !!me);
  const side = !!me && wide;
  const dark = options.headerTintColor === colors.cream;
  const unnamed = options.headerTitle === '';
  const focused = useIsFocused();
  useBarColour(colors.forest, dark && focused && !wide);
  const tint = dark ? colors.cream : colors.forest;
  return (
    <View
      style={{
        backgroundColor: dark ? colors.forest : colors.linen,
        paddingTop: insets.top + (side ? 34 : tab ? 12 : 8),
        paddingHorizontal: wide ? 40 : space.lg,
        paddingBottom: side ? 14 : tab ? 10 : 6,
      }}
    >
      {dark && focused && <StatusBar style="light" />}
      <View
        style={{
          width: '100%',
          maxWidth: side ? 1080 : 760,
          alignSelf: side ? 'flex-start' : 'center',
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 46,
          gap: 4,
        }}
      >
        {canGoBack && (
          <Pressable
            onPress={() => (router.canGoBack() || !me ? goBack() : router.replace(upFrom(route.name, me.role)))}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed, hovered }: Press) => [
              { width: 42, height: 42, marginLeft: -12, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
              eased,
              hovered && over(dark),
              pressed && { opacity: 0.55 },
            ]}
          >
            <Icon name="chevron-left" size={24} color={tint} />
          </Pressable>
        )}
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          aria-hidden={unnamed}
          style={[
            {
              flexGrow: side && !dark ? 0 : 1,
              flexShrink: 1,
              fontFamily: fonts.serif,
              color: dark ? colors.cream : colors.ink,
              opacity: unnamed ? 0 : 1,
            },
            eased as TextStyle,
            side && !dark
              ? { fontSize: 33, lineHeight: 42 }
              : tab
                ? { fontSize: 31, lineHeight: 39 }
                : { fontSize: 23, lineHeight: 30 },
            lining,
          ]}
        >
          {title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: side ? 6 : 0 }}>
          {options.headerRight?.({ tintColor: tint, canGoBack })}
        </View>
        {tab && !side && <HeaderButtons />}
      </View>
    </View>
  );
}
