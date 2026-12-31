import { useFonts } from 'expo-font';
import { type ErrorBoundaryProps, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { BottomBar } from '@/components/BottomBar';
import { CantReach } from '@/components/CantReach';
import { CookieBanner } from '@/components/CookieBanner';
// Loaded with the app, not a page: the browser offers this once, soon after opening.
import '@/components/HomeScreen';
import { NotificationHost } from '@/components/NotificationHost';
import { SideBar } from '@/components/SideBar';
import { SignalBar } from '@/components/SignalBar';
import { Starting } from '@/components/Starting';
import { ToastHost } from '@/components/Toast';
import { TourBar } from '@/components/TourBar';
import { ConfirmHost } from '@/components/ui';
import { useWide } from '@/components/useWide';
import { WentWrong } from '@/components/WentWrong';
import { StoreProvider, useStore } from '@/data/store';
import { keepApp } from '@/lib/keepApp';
import { colors, fonts } from '@/theme';

/** If a page breaks, it says so in its place and the menu keeps working. */
export const unstable_settings = { screenErrorBoundary: WentWrong };

/** If anything round the pages breaks, the same message fills the screen. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <WentWrong {...props} />;
}

function Gate({ children }: { children: React.ReactNode }) {
  const { ready, stuck } = useStore();
  if (stuck) return <CantReach />;
  return ready ? <>{children}</> : <Starting />;
}

/** The pages, with the menu along the bottom on a phone and down the side where there's room. */
function Shell() {
  const wide = useWide();
  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: colors.linen }}>
      {wide ? <SideBar /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flex: 1 }}>
          <AppStack />
          <ToastHost>
            <NotificationHost />
          </ToastHost>
        </View>
        <CookieBanner />
        <SignalBar />
        <TourBar />
      </View>
      {wide ? null : <BottomBar />}
    </View>
  );
}

export default function RootLayout() {
  const [loaded, failed] = useFonts({
    Montserrat_400Regular: require('../../assets/fonts/Montserrat_400Regular.ttf'),
    Montserrat_500Medium: require('../../assets/fonts/Montserrat_500Medium.ttf'),
    Montserrat_600SemiBold: require('../../assets/fonts/Montserrat_600SemiBold.ttf'),
    HoofHomeSerif_500Medium: require('../../assets/fonts/HoofHomeSerif_500Medium.ttf'),
    HoofHomeSerif_400Regular_Italic: require('../../assets/fonts/HoofHomeSerif_400Regular_Italic.ttf'),
    // The icons too, so they don't pop in after the words.
    HoofHomeIcons: require('../../assets/fonts/HoofHomeIcons.ttf'),
  });
  // If the letters can't be fetched, the phone's own will do.
  const ready = loaded || !!failed;
  useEffect(() => {
    if (ready) void keepApp();
  }, [ready]);
  if (!ready) return <Starting />;

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Gate>
          <Shell />
          <ConfirmHost />
        </Gate>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

// Every route except welcome, sign-up, log-in, the policies, coming back from paying and joining a yard needs someone signed
// in to a yard; signing out returns to welcome.
const SIGNED_IN_ROUTES = [
  'owner',
  'yard',
  'horse/[id]',
  'horse/edit',
  'horse/record',
  'lessons',
  'notifications',
  'features',
  'pricing',
  'reports',
  'accounts',
  'attention',
  'request',
  'requests',
  'visit',
  'yard-visit',
  'thread/[id]',
  'group/[barn]',
  'invoice/[id]',
  'invoice/new',
  'invoice/edit',
  'invoice/run',
  'invoice/auto',
  'event/[id]',
  'event/edit',
  'client/[id]',
  'booking',
  'ask',
  'service-request',
  'log-extra',
  'care-request',
  'profile',
  'broadcast',
  'notice',
  'noticeboard',
  'yard-settings',
  'help',
  'admin',
  'setup/horse',
  'setup/yard',
];

function AppStack() {
  const { me, account } = useStore();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.linen },
        headerShadowVisible: false,
        headerTintColor: colors.forest,
        headerTitleStyle: { fontFamily: fonts.serif, fontSize: 19, color: colors.ink },
        headerBackTitle: 'Back',
        header: (props) => <AppHeader {...(props as React.ComponentProps<typeof AppHeader>)} />,
        contentStyle: { backgroundColor: colors.linen },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* These draw their own headers (components/FrontDoor.tsx), as does joining a first yard. */}
      <Stack.Screen name="signup" options={{ title: 'Create an account', headerShown: false }} />
      <Stack.Screen name="login" options={{ title: 'Log in', headerShown: false }} />
      <Stack.Screen name="paid" options={{ title: 'Thank you', headerShown: false }} />
      <Stack.Screen name="policy" options={{ title: 'Policy' }} />
      <Stack.Protected guard={!!account}>
        <Stack.Screen name="join" options={{ title: 'Join a yard', headerShown: !!me }} />
      </Stack.Protected>
      <Stack.Protected guard={!!me}>
        {SIGNED_IN_ROUTES.map((name) => (
          <Stack.Screen
            key={name}
            name={name}
            options={name === 'owner' || name === 'yard' ? { headerShown: false } : undefined}
          />
        ))}
      </Stack.Protected>
    </Stack>
  );
}
