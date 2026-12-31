import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform } from 'react-native';

import { useStore } from '@/data/store';
import type { Role } from '@/data/types';
import { colors } from '@/theme';

import { AppHeader } from './AppHeader';
import type { IconName } from './ui';

export type TabDef = { name: string; title: string; icon: IconName; badge?: number; headerShown?: boolean; hidden?: boolean };

/** The menu's own pages. The menu itself is drawn once for the whole app (BottomBar, or SideBar on a wide screen). */
export function RoleTabs({ roles, tabs }: { roles: Role[]; tabs: TabDef[] }) {
  const { me } = useStore();
  if (!me || !roles.includes(me.role)) return <Redirect href="/" />;

  return (
    <Tabs
      tabBar={() => null}
      // In a browser, Back goes to the page they were last on, as on any website. On a phone it goes to the first tab.
      backBehavior={Platform.OS === 'web' ? 'fullHistory' : undefined}
      screenOptions={{
        header: (props) => <AppHeader tab {...(props as React.ComponentProps<typeof AppHeader>)} />,
        sceneStyle: { backgroundColor: colors.linen },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, href: t.hidden ? null : undefined, headerShown: t.headerShown ?? true }}
        />
      ))}
    </Tabs>
  );
}
