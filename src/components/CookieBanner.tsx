import { router } from 'expo-router';
import React, { useEffect, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/data/store';
import { analyticsOnWeb, isBannerShown, setConsent, startAnalytics, subscribe } from '@/lib/analytics';
import { colors, fonts, radius, shadow, space } from '@/theme';

import type { Press } from './press';
import { useWide } from './useWide';

/**
 * Asks once, on the web app only, whether Microsoft Clarity may be used. "Cookie settings" reopens it. It takes its own
 * room at the bottom of the screen rather than lying over the page, so it never hides a button, even on a small phone.
 */
export function CookieBanner() {
  const shown = useSyncExternalStore(subscribe, isBannerShown, () => false);
  const { me } = useStore();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    startAnalytics();
  }, []);
  if (!analyticsOnWeb || !shown) return null;
  // Signed in on a phone, the bottom bar is underneath and keeps clear of the edge of the screen itself.
  const edge = me && !wide ? 0 : insets.bottom;
  return (
    <View
      role="region"
      aria-label="Cookie choice"
      style={{
        flexDirection: wide ? 'row' : 'column',
        alignItems: wide ? 'center' : 'stretch',
        justifyContent: 'center',
        gap: wide ? space.xl : space.md,
        paddingHorizontal: wide ? space.xl : space.lg,
        paddingTop: wide ? 10 : space.lg,
        paddingBottom: (wide ? 10 : space.md) + edge,
        backgroundColor: colors.paper,
        boxShadow: shadow.float,
        zIndex: 40,
        // On a phone, a sheet with round corners: the page shows behind them.
        ...(wide ? null : { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, marginTop: -radius.lg }),
      }}
    >
      <Text
        style={{
          flexShrink: 1,
          maxWidth: wide ? 700 : undefined,
          fontFamily: fonts.sans,
          fontSize: 14,
          lineHeight: 20,
          color: colors.ink,
        }}
      >
        Can we use Microsoft Clarity cookies to see how people use the app, so we can make it easier? It never records what you
        write.{' '}
        <Text
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/policy', params: { doc: 'privacy' } })}
          style={{ fontFamily: fonts.sansMedium, textDecorationLine: 'underline' }}
        >
          More about cookies
        </Text>
      </Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Choice label="Accept" filled wide={wide} onPress={() => setConsent('yes')} />
        <Choice label="Reject" wide={wide} onPress={() => setConsent('no')} />
      </View>
    </View>
  );
}

/** Both the same size, so saying no is as easy as saying yes. */
function Choice({ label, filled, wide, onPress }: { label: string; filled?: boolean; wide: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed, hovered }: Press) => ({
        ...(wide ? { width: 120 } : { flexGrow: 1, flexBasis: 120 }),
        minHeight: 44,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.forest,
        backgroundColor: filled ? colors.forest : hovered ? colors.linen : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: filled ? colors.cream : colors.forest }}>{label}</Text>
    </Pressable>
  );
}
