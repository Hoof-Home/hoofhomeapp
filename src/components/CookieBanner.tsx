import { router } from 'expo-router';
import React, { useEffect, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';

import { analyticsOnWeb, isBannerShown, setConsent, startAnalytics, subscribe } from '@/lib/analytics';
import { colors, fonts, space } from '@/theme';
import { Row } from './ui';

/** Asks once, on the web app only, whether Microsoft Clarity may be used. "Cookie settings" reopens it. */
export function CookieBanner() {
  const shown = useSyncExternalStore(subscribe, isBannerShown, () => false);
  useEffect(() => {
    startAnalytics();
  }, []);
  if (!analyticsOnWeb || !shown) return null;
  return (
    <View
      accessibilityRole="none"
      accessibilityLabel="Cookie choice"
      style={{
        position: 'absolute',
        left: space.lg,
        right: space.lg,
        bottom: space.lg + 72,
        alignSelf: 'center',
        maxWidth: 560,
        marginHorizontal: 'auto',
        backgroundColor: colors.forest,
        borderRadius: 16,
        padding: space.lg,
        zIndex: 999,
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      }}
    >
      <Text style={{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: colors.cream, marginBottom: space.md }}>
        Can we use Microsoft Clarity cookies to see how people use the app, so we can make it easier? It never records what you
        write.{' '}
        <Text
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/policy', params: { doc: 'privacy' } })}
          style={{ textDecorationLine: 'underline', color: colors.cream }}
        >
          More about cookies
        </Text>
      </Text>
      <Row gap={space.md} style={{ flexWrap: 'wrap' }}>
        <Choice label="Accept" filled onPress={() => setConsent('yes')} />
        <Choice label="Reject" onPress={() => setConsent('no')} />
      </Row>
    </View>
  );
}

function Choice({ label, filled, onPress }: { label: string; filled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: 120,
        minHeight: 44,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: filled ? colors.saddle : colors.cream,
        backgroundColor: filled ? colors.saddle : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.cream }}>{label}</Text>
    </Pressable>
  );
}
