import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SCRIM, colors, fonts, lining, radius, shadow, space } from '@/theme';

import { Icon } from './Icon';

/**
 * Every pop-up in the app: it slides up from the bottom on a phone, where a thumb can reach it, and opens in the middle
 * of a wider screen. Tapping outside, the cross, or Escape closes it.
 */
export function Sheet({
  visible = true,
  onClose,
  title,
  note,
  children,
  footer,
  maxWidth = 440,
  padded = true,
}: {
  visible?: boolean;
  onClose: () => void;
  title?: string;
  /** A line under the title. */
  note?: string;
  children?: React.ReactNode;
  /** Buttons that stay in view while the rest scrolls. */
  footer?: React.ReactNode;
  maxWidth?: number;
  padded?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const phone = width < 640;
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    slide.setValue(0);
    Animated.timing(slide, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [visible, slide]);

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          justifyContent: phone ? 'flex-end' : 'center',
          alignItems: 'center',
          padding: phone ? 0 : space.xl,
        }}
      >
        <Pressable
          onPress={onClose}
          // The cross and Escape do the same job, so screen readers don't need this one.
          aria-hidden
          tabIndex={-1}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: SCRIM }}
        />
        <Animated.View
          style={{
            width: '100%',
            maxWidth: phone ? undefined : maxWidth,
            maxHeight: phone ? height - Math.max(insets.top, 24) - 24 : height - 64,
            backgroundColor: colors.paper,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            borderBottomLeftRadius: phone ? 0 : radius.lg,
            borderBottomRightRadius: phone ? 0 : radius.lg,
            boxShadow: shadow.float,
            overflow: 'hidden',
            transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [phone ? 60 : 14, 0] }) }],
          }}
        >
          {phone && (
            <View
              style={{
                alignSelf: 'center',
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.stone,
                marginTop: 10,
              }}
            />
          )}
          {!!title && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: space.md,
                paddingHorizontal: 20,
                paddingTop: phone ? 14 : 22,
                paddingBottom: space.md,
              }}
            >
              <View style={{ flex: 1, paddingTop: 3 }}>
                <Text
                  accessibilityRole="header"
                  aria-level={2}
                  style={[{ fontFamily: fonts.serif, fontSize: 24, lineHeight: 31, color: colors.ink }, lining]}
                >
                  {title}
                </Text>
                {!!note && (
                  <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 4 }}>
                    {note}
                  </Text>
                )}
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={8}
                style={({ pressed }) => ({
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  borderWidth: 1,
                  borderColor: colors.line,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Icon name="x" size={17} color={colors.forest} />
              </Pressable>
            </View>
          )}
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: padded ? 20 : 0,
              paddingTop: title ? space.sm : 20,
              paddingBottom: footer ? space.md : space.xl + (phone ? insets.bottom : 0),
            }}
          >
            {children}
          </ScrollView>
          {footer && (
            <View
              style={{
                paddingHorizontal: 20,
                paddingTop: space.md,
                paddingBottom: space.lg + (phone ? insets.bottom : 0),
                borderTopWidth: 1,
                borderTopColor: colors.line,
              }}
            >
              {footer}
            </View>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
