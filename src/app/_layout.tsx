import { Montserrat_400Regular, Montserrat_500Medium, Montserrat_600SemiBold } from '@expo-google-fonts/montserrat';
import { PlayfairDisplay_400Regular_Italic, PlayfairDisplay_500Medium } from '@expo-google-fonts/playfair-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

import { AppHeader } from '@/components/AppHeader';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Image, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomBar } from '@/components/BottomBar';
import { CookieBanner } from '@/components/CookieBanner';
import { NotificationHost } from '@/components/NotificationHost';
import { SaveProblem } from '@/components/SaveProblem';
import { SideBar } from '@/components/SideBar';
import { ToastHost } from '@/components/Toast';
import { TourBar } from '@/components/TourBar';
import { ConfirmHost } from '@/components/ui';
import { useWide } from '@/components/useWide';
import { StoreProvider, useStore } from '@/data/store';
import { colors, fonts } from '@/theme';

function Gate({ children }: { children: React.ReactNode }) {
  const { ready } = useStore();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, backgroundColor: colors.linen }}>
        <Image source={require('../../assets/mark-forest.png')} style={{ width: 64, height: 64 }} resizeMode="contain" />
        <ActivityIndicator color={colors.forest} />
      </View>
    );
  }
  return <>{children}</>;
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
          <ToastHost />
        </View>
        <SaveProblem />
        <TourBar />
      </View>
      {wide ? null : <BottomBar />}
    </View>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_600SemiBold,
    PlayfairDisplay_500Medium,
    PlayfairDisplay_400Regular_Italic,
  });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.linen }} />;

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Gate>
          <Shell />
          <ConfirmHost />
          <NotificationHost />
          <CookieBanner />
        </Gate>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

// Every route except welcome, sign-up, log-in, the policies and joining a yard needs someone signed in to a yard; signing out returns to welcome.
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
  'service-request',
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
