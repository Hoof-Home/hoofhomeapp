import Feather from '@expo/vector-icons/Feather';
import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack, upFrom } from '@/data/nav';
import { toldTo } from '@/data/notify';
import { useStore } from '@/data/store';
import { colors, fonts, lining, space } from '@/theme';
import { StoredImage } from '@/components/StoredImage';
import { type Press, eased } from './press';
import { usePageTitle } from './usePageTitle';
import { useWide } from './useWide';

/** The Hoof & Home mark and name, as on the home screens; or the yard's own logo and name, if it has added one. */
export function BrandMark({ large }: { large?: boolean }) {
  const { me, db } = useStore();
  const logo = me ? db.yard.brand?.logo : undefined;
  const size = large ? 32 : 28;
  if (logo)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
        <StoredImage
          uri={logo}
          style={{ width: size + 4, height: size + 4, borderRadius: 6 }}
          resizeMode="contain"
          accessibilityLabel={`${db.yard.name} logo`}
        />
        <Text
          numberOfLines={1}
          style={{ flexShrink: 1, fontFamily: fonts.sansMedium, letterSpacing: 2.4, fontSize: 13, color: colors.forest }}
        >
          {db.yard.name.toUpperCase()}
        </Text>
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Image source={require('../../assets/mark-forest.png')} style={{ width: size, height: size }} resizeMode="contain" />
      <Text style={{ fontFamily: fonts.sansMedium, letterSpacing: 3.4, fontSize: 13, color: colors.forest }}>HOOF & HOME</Text>
    </View>
  );
}

/** How many are waiting, on the corner of an icon. */
export function CountBadge({ count, style }: { count: number; style?: object }) {
  if (!count) return null;
  return (
    <View
      style={[
        {
          minWidth: 18,
          height: 18,
          paddingHorizontal: 5,
          borderRadius: 9,
          backgroundColor: colors.saddle,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Text style={[{ fontFamily: fonts.sansBold, fontSize: 10.5, lineHeight: 14, color: colors.cream }, lining]}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  children,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed, hovered }: Press) => [
        { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
        eased,
        hovered && { backgroundColor: 'rgba(122, 74, 52, 0.08)' },
        pressed && { opacity: 0.55 },
      ]}
    >
      <Feather aria-hidden name={icon} size={20} color={colors.forest} />
      {children}
    </Pressable>
  );
}

/** Notifications (with how many are unread) and settings, from every page once signed in. */
export function HeaderButtons({ here }: { here?: string }) {
  const { me, db } = useStore();
  if (!me) return null;
  const unread = toldTo(db, me.id).filter((n) => !n.read).length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -8 }}>
      {here !== 'notifications' && (
        <RoundButton icon="bell" label={`Notifications, ${unread} unread`} onPress={() => router.push('/notifications')}>
          <CountBadge count={unread} style={{ position: 'absolute', top: 1, right: 0 }} />
        </RoundButton>
      )}
      {here !== 'profile' && <RoundButton icon="settings" label="Settings" onPress={() => router.push('/profile')} />}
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
  /** One of the menu's own pages, which have nothing above them to go back to. */
  tab?: boolean;
};

/**
 * The header on every page but the home screens: the brand along the top with notifications and settings, then a back
 * button, the page title and any button the page adds on the right. On a wide screen the brand and buttons are in the
 * menu down the side, so it's just the title.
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
  return (
    <View
      style={{
        backgroundColor: colors.linen,
        paddingTop: insets.top + (side ? 26 : 6),
        paddingHorizontal: wide ? 40 : space.lg,
        paddingBottom: side ? space.sm : 4,
      }}
    >
      <View style={{ width: '100%', maxWidth: side ? 1080 : 760, alignSelf: side ? 'flex-start' : 'center' }}>
        {!side && (
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: space.md }}
          >
            <BrandMark />
            <HeaderButtons here={route.name} />
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 42, gap: 2 }}>
          {canGoBack && (
            <Pressable
              onPress={() => (router.canGoBack() || !me ? goBack() : router.replace(upFrom(route.name, me.role)))}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed, hovered }: Press) => [
                { width: 38, height: 38, marginLeft: -10, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
                eased,
                hovered && { backgroundColor: 'rgba(122, 74, 52, 0.08)' },
                pressed && { opacity: 0.55 },
              ]}
            >
              <Feather aria-hidden name="chevron-left" size={26} color={colors.forest} />
            </Pressable>
          )}
          <Text
            numberOfLines={1}
            accessibilityRole="header"
            style={[
              {
                flexGrow: side ? 0 : 1,
                flexShrink: 1,
                fontFamily: fonts.serif,
                fontSize: side ? 28 : 23,
                lineHeight: side ? 36 : 30,
                color: colors.ink,
              },
              lining,
            ]}
          >
            {title}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: side ? 6 : 0 }}>
            {options.headerRight?.({ tintColor: colors.forest, canGoBack })}
          </View>
        </View>
      </View>
    </View>
  );
}
