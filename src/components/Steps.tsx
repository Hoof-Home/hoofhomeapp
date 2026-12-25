import { Stack } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { colors, space } from '@/theme';

import { Body, Button, LinkText, Row, Screen, Small, Title } from './ui';

/**
 * One step of setting something up: how far along they are, the step itself, and Back and Next always in view at the
 * bottom. "Finish later" is at the top of every step.
 */
export function Steps({
  title,
  steps,
  step,
  intro,
  children,
  onBack,
  onNext,
  nextLabel = 'Next',
  nextOff,
  onLater,
}: {
  title: string;
  steps: readonly string[];
  step: number;
  /** A line or two under the step's name. */
  intro?: string;
  children: React.ReactNode;
  /** Left out on the first step. */
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextOff?: boolean;
  onLater?: () => void;
}) {
  return (
    <>
      <Stack.Screen
        options={{ title, headerRight: () => (onLater ? <LinkText label="Finish later" onPress={onLater} /> : null) }}
      />
      {/* A fresh page for each step, so every one starts from the top. */}
      <Screen
        key={step}
        footer={
          <Row gap={10}>
            {onBack && <Button variant="secondary" label="Back" onPress={onBack} style={{ paddingHorizontal: 24 }} />}
            <Button label={nextLabel} onPress={onNext} disabled={nextOff} style={{ flex: 1 }} />
          </Row>
        }
      >
        <View accessible accessibilityLabel={`Step ${step + 1} of ${steps.length}`}>
          <Row gap={5}>
            {steps.map((s, i) => (
              <View
                key={s}
                style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? colors.forest : colors.stone }}
              />
            ))}
          </Row>
          <Small style={{ marginTop: space.sm }}>
            Step {step + 1} of {steps.length}
          </Small>
        </View>
        <Title style={{ marginTop: 2, marginBottom: intro ? 6 : space.lg }}>{steps[step]}</Title>
        {!!intro && (
          <Body muted style={{ marginBottom: 22 }}>
            {intro}
          </Body>
        )}
        {children}
      </Screen>
    </>
  );
}
