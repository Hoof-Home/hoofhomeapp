import Feather from '@expo/vector-icons/Feather';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';

import { colors, fonts, shadow, space } from '@/theme';

type ToastMessage = { id: number; text: string; undo?: () => void; icon?: React.ComponentProps<typeof Feather>['name'] };

let show: ((t: ToastMessage) => void) | undefined;
let count = 0;

/**
 * A short message at the bottom of the screen saying that something worked ("Marked done"), with Undo where it can be
 * undone. It goes by itself.
 */
export function toast(text: string, opts: { undo?: () => void; icon?: ToastMessage['icon'] } = {}) {
  show?.({ id: ++count, text, ...opts });
  if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(text);
}

/** Mount once, over the pages: it sits just above the bottom bar. */
export function ToastHost() {
  const [t, setT] = useState<ToastMessage | undefined>();
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    show = setT;
    return () => {
      show = undefined;
    };
  }, []);

  useEffect(() => {
    if (!t) return;
    const native = Platform.OS !== 'web';
    slide.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    const timer = setTimeout(
      () =>
        Animated.timing(slide, { toValue: 0, duration: 180, useNativeDriver: native }).start(({ finished }) => {
          if (finished) setT((now) => (now?.id === t.id ? undefined : now));
        }),
      t.undo ? 7000 : 3600,
    );
    return () => clearTimeout(timer);
  }, [t, slide]);

  return (
    <View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: space.lg,
        alignItems: 'center',
        paddingHorizontal: space.lg,
        zIndex: 50,
      }}
    >
      {t && (
        <Animated.View
          key={t.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            maxWidth: 480,
            minHeight: 48,
            paddingLeft: space.lg,
            paddingRight: t.undo ? 6 : space.lg,
            borderRadius: 24,
            backgroundColor: colors.ink,
            boxShadow: shadow.float,
            opacity: slide,
            transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          }}
        >
          <Feather aria-hidden name={t.icon ?? 'check'} size={17} color={colors.cream} />
          <Text
            style={{
              flexShrink: 1,
              fontFamily: fonts.sansMedium,
              fontSize: 14,
              lineHeight: 19,
              color: colors.cream,
              paddingVertical: 10,
            }}
          >
            {t.text}
          </Text>
          {t.undo && (
            <Pressable
              onPress={() => {
                t.undo?.();
                setT(undefined);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Undo: ${t.text}`}
              style={({ pressed }) => ({
                minHeight: 38,
                paddingHorizontal: 14,
                borderRadius: 19,
                justifyContent: 'center',
                backgroundColor: pressed ? 'rgba(245, 231, 214, 0.24)' : 'rgba(245, 231, 214, 0.14)',
              })}
            >
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.cream }}>Undo</Text>
            </Pressable>
          )}
        </Animated.View>
      )}
    </View>
  );
}
