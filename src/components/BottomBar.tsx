import { Feather } from '@expo/vector-icons';
import { router, usePathname, useSegments } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { on } from '@/data/features';
import { useStore } from '@/data/store';
import { allGroupsUnread } from '@/data/groups';
import { unreadCount } from '@/data/util';
import { colors, fonts } from '@/theme';

import type { TabDef } from './RoleTabs';

/** The tabs for the signed-in person's role, shared by the tab layouts and the bar on every other page. */
export function useRoleTabs(): { base: '/yard' | '/owner'; tabs: TabDef[] } | null {
  const { db, me } = useStore();
  if (!me) return null;
  if (me.role === 'owner') {
    return {
      base: '/owner',
      tabs: [
        { name: 'index', title: 'Home', icon: 'home', headerShown: false },
        { name: 'horses', title: 'My horses', icon: 'heart' },
        { name: 'diary', title: 'Diary', icon: 'calendar' },
        {
          name: 'messages',
          title: 'Messages',
          icon: 'message-circle',
          badge: unreadCount(db, me.id, 'owner', me.id) + allGroupsUnread(db, me),
          hidden: !on(db, 'messages'),
        },
        { name: 'account', title: 'Account', icon: 'credit-card', hidden: !on(db, 'billing') },
      ],
    };
  }
  // Staff look after the horses and post in barn groups; private messages with owners and billing stay with the yard owner.
  const staff = me.role === 'staff';
  const unread =
    (staff ? 0 : db.users.filter((u) => u.role === 'owner').reduce((s, u) => s + unreadCount(db, u.id, 'yard', me.id), 0)) +
    allGroupsUnread(db, me);
  return {
    base: '/yard',
    tabs: [
      { name: 'index', title: 'Today', icon: 'sun', headerShown: false },
      { name: 'horses', title: 'Horses', icon: 'heart' },
      { name: 'yard', title: 'Yard', icon: 'grid' },
      { name: 'diary', title: 'Diary', icon: 'calendar' },
      {
        name: 'messages',
        title: 'Messages',
        icon: 'message-circle',
        badge: unread,
        hidden: !on(db, 'messages'),
      },
      { name: 'billing', title: 'Billing', icon: 'credit-card', hidden: staff || !on(db, 'billing') },
    ],
  };
}

// Which tab a page belongs under, so the bar shows where you are.
const SECTION: Record<string, string> = {
  horse: 'horses',
  client: 'horses',
  thread: 'messages',
  group: 'messages',
  broadcast: 'messages',
  event: 'diary',
  lessons: 'diary',
  booking: 'diary',
  invoice: 'billing',
  'yard-settings': 'yard',
  noticeboard: 'index',
  notice: 'index',
  attention: 'index',
  requests: 'index',
  request: 'index',
  notifications: 'index',
  reports: 'index',
  visit: 'index',
  'care-request': 'index',
  'service-request': 'index',
};

// Pages before signing in, and the tab pages themselves (which have their own bar).
const NO_BAR = new Set(['', 'index', 'signup', 'join', 'owner', 'yard', '+not-found']);

/** The bottom bar on pages outside the tabs, matching the tab bar, so it shows on every page. */
export function BottomBar() {
  const segments = useSegments() as string[];
  const pathname = usePathname();
  const roleTabs = useRoleTabs();
  const insets = useSafeAreaInsets();
  const first = segments[0] ?? '';
  if (!roleTabs || NO_BAR.has(first) || pathname === '/') return null;

  const visible = roleTabs.tabs.filter((t) => !t.hidden);
  let current = SECTION[first];
  if (current === 'billing' && roleTabs.base === '/owner') current = 'account';
  if (!visible.some((t) => t.name === current)) current = '';

  return (
    <View style={[styles.bar, { paddingBottom: Platform.OS === 'web' ? 6 : Math.max(insets.bottom, 6) }]}>
      {visible.map((t) => {
        const active = t.name === current;
        const color = active ? colors.forest : colors.faint;
        return (
          <Pressable
            key={t.name}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityLabel={t.title}
            style={styles.tab}
            onPress={() => router.navigate(t.name === 'index' ? roleTabs.base : `${roleTabs.base}/${t.name}`)}
          >
            <View>
              <Feather name={t.icon} size={21} color={color} />
              {t.badge ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{t.badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {t.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.paper,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.stone,
    paddingTop: 7,
    minHeight: Platform.OS === 'web' ? 62 : 56,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: fonts.sansMedium, fontSize: 10.5, lineHeight: 14 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.saddle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.white, fontSize: 10, fontFamily: fonts.sansMedium },
});
