import React from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '@/theme';

import { StoredImage } from './StoredImage';
import { Icon, Row, Small, Strong } from './ui';

/** A picture filling the screen: a passport page, a payment screenshot. Tapping anywhere closes it. */
export function PictureViewer({
  uri,
  title,
  note,
  onClose,
  children,
}: {
  uri?: string;
  title?: string;
  note?: string;
  onClose: () => void;
  /** Buttons for what can be done with it. */
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={!!uri}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(20, 26, 21, 0.94)' }}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={`${title ?? 'Picture'}. Tap to close`}
          style={{ flex: 1, padding: space.lg, paddingTop: insets.top + space.lg }}
        >
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.md }}>
            <View style={{ flex: 1 }}>
              {!!title && <Strong style={{ color: colors.cream }}>{title}</Strong>}
              {!!note && <Small style={{ color: colors.cream, opacity: 0.8 }}>{note}</Small>}
            </View>
            <Icon name="x" size={26} color={colors.cream} />
          </Row>
          {!!uri && <StoredImage uri={uri} resizeMode="contain" style={{ flex: 1, width: '100%' }} />}
        </Pressable>
        {children && (
          <Row
            gap={10}
            style={{ justifyContent: 'center', paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.lg }}
          >
            {children}
          </Row>
        )}
      </View>
    </Modal>
  );
}
