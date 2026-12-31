import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';

import { useStore } from '@/data/store';
import { colors, fonts, radius, shadow, space } from '@/theme';

import { Icon, type IconName } from './Icon';
import { useTakenUp } from './keepClear';

type ToastMessage = { id: number; text: string; undo?: () => void; icon?: IconName };

let show: ((t: ToastMessage) => void) | undefined;
let count = 0;

/** With no signal, nothing has reached anyone else yet, so "James has been told" becomes "James will be told". */
const LATER: [RegExp, string][] = [
  [/everyone’s been told/, 'everyone will be told when there’s signal'],
  [/(?:has|have) been told( why)?/, 'will be told$1 when there’s signal'],
  [/^Sent\. .*/, 'It’ll be sent when there’s signal'],
  [/^Sent to (.+)/, 'It’ll be sent to $1 when there’s signal'],
  [/ sent( to the yard)?$/, ' will be sent$1 when there’s signal'],
];
const later = (text: string) => LATER.reduce((t, [now, then]) => t.replace(now, then), text);

/**
 * A short message at the bottom of the screen saying that something worked ("Marked done"), with Undo where it can be
 * undone. It goes by itself.
 */
export function toast(text: string, opts: { undo?: () => void; icon?: ToastMessage['icon'] } = {}) {
  show?.({ id: ++count, text, ...opts });
}

/**
 * Mount once, over the pages: it sits just above the bottom bar, and above a button fixed to the bottom of the page. News
 * that pops up (`children`) goes in the same place, so nothing ever covers the way back or a page's own buttons.
 */
export function ToastHost({ children }: { children?: React.ReactNode }) {
  const takenUp = useTakenUp();
  const [t, setT] = useState<ToastMessage | undefined>();
  const [slide] = useState(() => new Animated.Value(0));
  const lost = useStore().signal?.state === 'lost';
  const text = t && (lost ? later(t.text) : t.text);

  useEffect(() => {
    if (text && Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(text);
  }, [text]);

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
        bottom: takenUp + space.lg,
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: space.lg,
        zIndex: 50,
      }}
    >
      {children}
      {t && (
        <Animated.View
          key={t.id}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 11,
            maxWidth: 480,
            minHeight: 50,
            paddingLeft: space.lg,
            paddingRight: t.undo ? 4 : 18,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: 'rgba(216, 193, 153, 0.45)',
            backgroundColor: colors.forestDeep,
            boxShadow: shadow.float,
            opacity: slide,
            transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          }}
        >
          <Icon name={t.icon ?? 'check'} size={18} color={colors.brassPale} />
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
            {text}
          </Text>
          {t.undo && (
            <Pressable
              onPress={() => {
                t.undo?.();
                setT(undefined);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Undo: ${text}`}
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 12,
                justifyContent: 'center',
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View style={{ borderBottomWidth: 1, borderBottomColor: colors.brass }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, lineHeight: 19, color: colors.cream }}>Undo</Text>
              </View>
            </Pressable>
          )}
        </Animated.View>
      )}
    </View>
  );
}
