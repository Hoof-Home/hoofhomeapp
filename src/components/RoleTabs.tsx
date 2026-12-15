import { Feather } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform } from 'react-native';

import { useStore } from '@/data/store';
import type { Role } from '@/data/types';
import { colors, fonts } from '@/theme';

import { AppHeader } from './AppHeader';
import type { IconName } from './ui';

export type TabDef = { name: string; title: string; icon: IconName; badge?: number; headerShown?: boolean; hidden?: boolean };

export function RoleTabs({ roles, tabs }: { roles: Role[]; tabs: TabDef[] }) {
  const { me } = useStore();
  if (!me || !roles.includes(me.role)) return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.linen },
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: fonts.serif, fontSize: 22, color: colors.ink },
        headerTitleAlign: 'left',
        header: (props) => <AppHeader {...(props as React.ComponentProps<typeof AppHeader>)} />,
        sceneStyle: { backgroundColor: colors.linen },
        tabBarActiveTintColor: colors.forest,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: {
          backgroundColor: colors.paper,
          borderTopColor: colors.stone,
          ...(Platform.OS === 'web' ? { height: 62, paddingBottom: 6 } : null),
        },
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 10.5, lineHeight: 14 },
        tabBarBadgeStyle: { backgroundColor: colors.saddle, color: colors.white, fontSize: 10 },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            href: t.hidden ? null : undefined,
            headerShown: t.headerShown ?? true,
            tabBarBadge: t.badge ? t.badge : undefined,
            tabBarIcon: ({ color, size }) => <Feather name={t.icon} color={String(color)} size={size - 2} />,
          }}
        />
      ))}
    </Tabs>
  );
}
