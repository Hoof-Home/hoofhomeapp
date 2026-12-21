import { Montserrat_400Regular, Montserrat_500Medium, Montserrat_600SemiBold } from '@expo-google-fonts/montserrat';
import { PlayfairDisplay_400Regular_Italic, PlayfairDisplay_500Medium } from '@expo-google-fonts/playfair-display';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

import { AppHeader } from '@/components/AppHeader';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomBar } from '@/components/BottomBar';
import { CookieBanner } from '@/components/CookieBanner';
import { NotificationHost } from '@/components/NotificationHost';
import { ConfirmHost } from '@/components/ui';
import { StoreProvider, useStore } from '@/data/store';
import { colors, fonts } from '@/theme';

function Gate({ children }: { children: React.ReactNode }) {
  const { ready } = useStore();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.linen }}>
        <ActivityIndicator color={colors.forest} />
      </View>
    );
  }
  return <>{children}</>;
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
          <View style={{ flex: 1, backgroundColor: colors.linen }}>
            <View style={{ flex: 1 }}>
              <AppStack />
            </View>
            <BottomBar />
          </View>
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
  'invoice/run',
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
      <Stack.Screen name="signup" options={{ title: 'Create an account' }} />
      <Stack.Screen name="login" options={{ title: 'Log in' }} />
      <Stack.Screen name="policy" options={{ title: 'Policy' }} />
      <Stack.Protected guard={!!account}>
        <Stack.Screen name="join" options={{ title: 'Join a yard' }} />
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
