import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toldTo } from '@/data/notify';
import { useStore } from '@/data/store';
import type { Role } from '@/data/types';
import { colors, fonts, space } from '@/theme';

import { BrandMark, CountBadge } from './AppHeader';
import { useMenu } from './BottomBar';
import { type Press, eased } from './press';
import { PersonAvatar } from './ui';

export const SIDEBAR_WIDTH = 248;

const ROLE: Record<Role, string> = { yard: 'Yard owner', staff: 'Yard staff', owner: 'Horse owner' };

/** The menu on a wide screen: the same pages as the bottom bar, with notifications, settings and who's signed in. */
export function SideBar() {
  const menu = useMenu();
  const { me, db } = useStore();
  const insets = useSafeAreaInsets();
  if (!menu || !me) return null;
  const unread = toldTo(db, me.id).filter((n) => !n.read).length;
  return (
    <View
      style={{
        width: SIDEBAR_WIDTH,
        backgroundColor: colors.paper,
        borderRightWidth: 1,
        borderRightColor: colors.oat,
        paddingTop: insets.top + 26,
        paddingBottom: space.lg,
        paddingHorizontal: 14,
      }}
    >
      <Pressable
        onPress={menu.items[0]?.go}
        accessibilityRole="link"
        accessibilityLabel="Home"
        style={{ paddingHorizontal: 10, marginBottom: 26 }}
      >
        <BrandMark large />
      </Pressable>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }}>
        {menu.items.map((t) => (
          <Item
            key={t.name}
            icon={t.icon}
            label={t.title}
            badge={t.badge}
            active={t.active && menu.here !== 'notifications'}
            onPress={t.go}
          />
        ))}
        <View style={{ height: 1, backgroundColor: colors.oat, marginVertical: 14, marginHorizontal: 10 }} />
        <Item
          icon="bell"
          label="Notifications"
          badge={unread}
          active={menu.here === 'notifications'}
          onPress={() => router.navigate('/notifications')}
        />
        <Item icon="settings" label="Settings" active={menu.here === 'profile'} onPress={() => router.navigate('/profile')} />
        <Item icon="help-circle" label="Help" active={menu.here === 'help'} onPress={() => router.navigate('/help')} />
      </ScrollView>
      <Pressable
        onPress={() => router.navigate('/profile')}
        accessibilityRole="link"
        accessibilityLabel={`Signed in as ${me.name}, ${ROLE[me.role]} at ${db.yard.name}`}
        style={({ hovered }: Press) => [
          { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14 },
          eased,
          hovered && { backgroundColor: colors.linen },
        ]}
      >
        <PersonAvatar name={me.name} size={36} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sansBold, fontSize: 13, lineHeight: 18, color: colors.ink }}>
            {me.name}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 12, lineHeight: 16, color: colors.muted }}>
            {db.yard.name}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

function Item({
  icon,
  label,
  badge,
  active,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  badge?: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      aria-current={active ? 'page' : undefined}
      accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
      style={({ pressed, hovered }: Press) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, borderRadius: 12 },
        eased,
        hovered && !active && { backgroundColor: colors.linen },
        active && { backgroundColor: colors.moss },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Feather aria-hidden name={icon} size={19} color={active ? colors.forest : colors.muted} />
      <Text
        style={{
          flex: 1,
          fontFamily: active ? fonts.sansBold : fonts.sansMedium,
          fontSize: 14.5,
          color: active ? colors.forest : colors.ink,
        }}
      >
        {label}
      </Text>
      <CountBadge count={badge ?? 0} />
    </Pressable>
  );
}
