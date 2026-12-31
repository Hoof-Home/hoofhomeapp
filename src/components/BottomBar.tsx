import { type Href, router, usePathname, useSegments } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { on } from '@/data/features';
import { useStore } from '@/data/store';
import { allGroupsUnread } from '@/data/groups';
import { sectionOf } from '@/data/nav';
import { unreadCount } from '@/data/util';
import { colors, fonts } from '@/theme';

import { CountBadge } from './AppHeader';
import { Icon } from './Icon';
import { type Press, eased } from './press';
import type { TabDef } from './RoleTabs';

/** The tabs for the signed-in person's role: along the bottom on a phone, down the side on a wide screen. */
export function useRoleTabs(): { base: '/yard' | '/owner'; tabs: TabDef[] } | null {
  const { db, me } = useStore();
  if (!me) return null;
  if (me.role === 'owner') {
    return {
      base: '/owner',
      tabs: [
        { name: 'index', title: 'Home', icon: 'home', headerShown: false },
        { name: 'horses', title: 'My horses', icon: 'horse' },
        { name: 'diary', title: 'Diary', icon: 'calendar' },
        {
          name: 'messages',
          title: 'Messages',
          icon: 'message-circle',
          badge: unreadCount(db, me.id, 'owner', me.id) + allGroupsUnread(db, me),
          hidden: !on(db, 'messages'),
        },
        { name: 'account', title: 'Account', icon: 'receipt', hidden: !on(db, 'billing') },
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
      { name: 'horses', title: 'Horses', icon: 'horse' },
      { name: 'diary', title: 'Diary', icon: 'calendar' },
      {
        name: 'messages',
        title: 'Messages',
        icon: 'message-circle',
        badge: unread,
        hidden: !on(db, 'messages'),
      },
      { name: 'billing', title: 'Billing', icon: 'receipt', hidden: staff || !on(db, 'billing') },
      // Where the stables used to be. It only sends older links on, but has to be here for them to open it.
      { name: 'yard', title: 'Horses', icon: 'horse', hidden: true },
    ],
  };
}

/** The menu's items, which one you're on, and how to go to each. Nothing for anyone who isn't signed in to a yard. */
export function useMenu() {
  const segments = useSegments() as string[];
  const pathname = usePathname();
  const { me } = useStore();
  const roleTabs = useRoleTabs();
  const first = segments[0] ?? '';
  if (!me || !roleTabs || pathname === '/') return null;

  const inTabs = first === 'yard' || first === 'owner';
  const visible = roleTabs.tabs.filter((t) => !t.hidden);
  const section = inTabs ? (segments[1] ?? 'index') : sectionOf(first, me.role);
  const current = visible.some((t) => t.name === section) ? section : undefined;
  return {
    here: first,
    items: visible.map((t) => ({
      ...t,
      active: t.name === current,
      go: () => {
        const to = (t.name === 'index' ? roleTabs.base : `${roleTabs.base}/${t.name}`) as Href;
        // From a page further in, close it (and any others) rather than piling the tab on top.
        if (inTabs) router.navigate(to);
        else router.dismissTo(to);
      },
    })),
  };
}

/** The bottom bar, on every page once signed in. The page you're on has its icon filled in and a brass line over it. */
export function BottomBar() {
  const menu = useMenu();
  const insets = useSafeAreaInsets();
  if (!menu) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        justifyContent: 'center',
        backgroundColor: colors.paper,
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingBottom: Math.max(insets.bottom, 4),
      }}
    >
      {menu.items.map((t) => {
        const color = t.active ? colors.forest : colors.muted;
        return (
          <Pressable
            key={t.name}
            accessibilityRole="tab"
            aria-selected={t.active}
            accessibilityLabel={t.badge ? `${t.title}, ${t.badge} unread` : t.title}
            style={({ pressed }: Press) => [
              { flex: 1, maxWidth: 140, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 4 },
              eased,
              pressed && { opacity: 0.6 },
            ]}
            onPress={t.go}
          >
            {t.active && <View style={{ position: 'absolute', top: -1, width: 34, height: 2, backgroundColor: colors.brass }} />}
            <View>
              <Icon name={t.icon} size={23} color={color} solid={t.active} />
              <CountBadge count={t.badge ?? 0} style={{ position: 'absolute', top: -5, left: 14 }} />
            </View>
            <Text
              style={{ fontFamily: t.active ? fonts.sansBold : fonts.sansMedium, fontSize: 11.5, lineHeight: 15, color }}
              numberOfLines={1}
            >
              {t.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
