import React, { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button, Row } from '@/components/ui';
import { colors, fonts, radius, space } from '@/theme';

/**
 * Cancel (say no to) a request, with a one-line reason the owner will see.
 * Shows a Cancel button; tapping it opens the reason box.
 */
export function CancelRequest({ onCancel }: { onCancel: (reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!open) return <Button small variant="secondary" icon="slash" label="Cancel" onPress={() => setOpen(true)} />;
  const send = () => reason.trim() && onCancel(reason.trim());
  return (
    <View style={{ width: '100%', marginTop: space.sm }}>
      <TextInput
        value={reason}
        onChangeText={setReason}
        onSubmitEditing={send}
        autoFocus
        maxLength={80}
        returnKeyType="send"
        placeholder="Reason, e.g. clippers away for repair"
        placeholderTextColor={colors.faint}
        accessibilityLabel="Reason for cancelling"
        style={{
          borderWidth: 0.5,
          borderColor: colors.stone,
          borderRadius: radius.md,
          paddingHorizontal: 12,
          paddingVertical: 8,
          fontFamily: fonts.sans,
          fontSize: 14,
          color: colors.ink,
          backgroundColor: colors.paper,
        }}
      />
      <Row style={{ marginTop: space.sm }}>
        <Button small variant="danger" icon="slash" label="Cancel request" disabled={!reason.trim()} onPress={send} />
        <Button
          small
          variant="ghost"
          label="Keep it"
          onPress={() => {
            setOpen(false);
            setReason('');
          }}
        />
      </Row>
    </View>
  );
}
