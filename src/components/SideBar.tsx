import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toldTo } from '@/data/notify';
import { useStore } from '@/data/store';
import type { Role } from '@/data/types';
import { colors, fonts, space } from '@/theme';

import { BrandMark, CountBadge } from './AppHeader';
import { useMenu } from './BottomBar';
import { Icon, type IconName } from './Icon';
import { type Press, eased } from './press';
import { PersonAvatar } from './ui';

export const SIDEBAR_WIDTH = 248;
/** Shorter than this, as on a small laptop, and the menu closes up a little so that all of it still shows. */
const SHORT = 700;

const ROLE: Record<Role, string> = { yard: 'Yard owner', staff: 'Yard staff', owner: 'Horse owner' };

/**
 * The menu on a wide screen: the same pages as the bottom bar, with notifications, settings and who's signed in. It's dark
 * green like the top of the home pages, so the two make one frame round the page.
 */
export function SideBar() {
  const menu = useMenu();
  const { me, db } = useStore();
  const insets = useSafeAreaInsets();
  const short = useWindowDimensions().height < SHORT;
  if (!menu || !me) return null;
  const unread = toldTo(db, me.id).filter((n) => !n.read).length;
  return (
    <View
      style={{
        width: SIDEBAR_WIDTH,
        backgroundColor: colors.forest,
        paddingTop: insets.top + (short ? 24 : 34),
        paddingBottom: short ? space.sm : space.lg,
      }}
    >
      <Pressable
        onPress={menu.items[0]?.go}
        accessibilityRole="link"
        accessibilityLabel="Home"
        style={{ paddingHorizontal: 26, marginBottom: short ? 20 : 34 }}
      >
        <BrandMark large dark />
      </Pressable>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: short ? 0 : 2 }} showsVerticalScrollIndicator={false}>
        {menu.items.map((t) => (
          <Item
            key={t.name}
            icon={t.icon}
            label={t.title}
            badge={t.badge}
            active={t.active && menu.here !== 'notifications'}
            short={short}
            onPress={t.go}
          />
        ))}
        <View style={{ height: 1, backgroundColor: LINE, marginVertical: short ? 10 : 18, marginHorizontal: 26 }} />
        <Item
          icon="bell"
          label="Notifications"
          badge={unread}
          active={menu.here === 'notifications'}
          short={short}
          onPress={() => router.navigate('/notifications')}
        />
        <Item
          icon="settings"
          label="Settings"
          active={SETTINGS.has(menu.here)}
          short={short}
          onPress={() => router.navigate('/profile')}
        />
        <Item
          icon="help-circle"
          label="Help"
          active={menu.here === 'help'}
          short={short}
          onPress={() => router.navigate('/help')}
        />
      </ScrollView>
      <View style={{ height: 1, backgroundColor: LINE, marginHorizontal: 26, marginBottom: 8 }} />
      <Pressable
        onPress={() => router.navigate('/profile')}
        accessibilityRole="link"
        accessibilityLabel={`Signed in as ${me.name}, ${ROLE[me.role]} at ${db.yard.name}`}
        style={({ hovered }: Press) => [
          { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 26 },
          eased,
          hovered && { backgroundColor: OVER },
        ]}
      >
        <PersonAvatar name={me.name} size={38} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sansBold, fontSize: 13.5, lineHeight: 18, color: colors.cream }}>
            {me.name}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 17, color: colors.brassPale }}>
            {db.yard.name}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/** Pages of settings, for all of which Settings is lit up. */
const SETTINGS = new Set(['profile', 'yard-settings', 'pricing', 'features']);
const LINE = 'rgba(216, 193, 153, 0.28)';
const OVER = 'rgba(245, 231, 214, 0.06)';

function Item({
  icon,
  label,
  badge,
  active,
  short,
  onPress,
}: {
  icon: IconName;
  label: string;
  badge?: number;
  active: boolean;
  short: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      aria-current={active ? 'page' : undefined}
      accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
      style={({ pressed, hovered }: Press) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          minHeight: short ? 44 : 48,
          paddingLeft: 23,
          paddingRight: 24,
          borderLeftWidth: 3,
          borderLeftColor: active ? colors.brass : 'transparent',
        },
        eased,
        (hovered || active) && { backgroundColor: OVER },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Icon name={icon} size={21} color={active ? colors.brassPale : colors.cream} solid={active} />
      <Text
        style={{
          flex: 1,
          fontFamily: active ? fonts.sansBold : fonts.sansMedium,
          fontSize: 14.5,
          lineHeight: 20,
          color: colors.cream,
          opacity: active ? 1 : 0.86,
        }}
      >
        {label}
      </Text>
      <CountBadge count={badge ?? 0} dark />
    </Pressable>
  );
}
