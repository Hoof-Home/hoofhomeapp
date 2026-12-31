import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { colors, fonts, lining, space } from '@/theme';

import { BrandMark, HeaderButtons } from './AppHeader';
import { arch, level } from './ui';
import { useBarColour } from './usePageTitle';
import { useWide } from './useWide';

/**
 * Stable doors, one inside another, in fine brass lines: the ornament on the dark green. It stands on the bottom edge of
 * whatever it's in, which needs `overflow: 'hidden'` if it's to be cut off.
 */
export function Arches({
  width,
  height = width * 1.3,
  rings = 5,
  gap = 13,
  strength = 0.3,
  style,
}: {
  width: number;
  height?: number;
  rings?: number;
  gap?: number;
  /** How plainly it shows, from 0 to 1. */
  strength?: number;
  style?: ViewStyle;
}) {
  return (
    <View aria-hidden pointerEvents="none" style={[{ position: 'absolute', bottom: 0, width, height }, style]}>
      {Array.from({ length: rings }, (_, i) => {
        const w = width - i * gap * 2;
        return (
          <View
            key={i}
            style={[
              {
                position: 'absolute',
                left: i * gap,
                bottom: 0,
                width: w,
                height: height - i * gap,
                borderWidth: 1,
                borderBottomWidth: 0,
                // Fainter towards the middle, as if looking through them.
                borderColor: `rgba(216, 193, 153, ${(strength * (1 - i / (rings + 1.5))).toFixed(3)})`,
              },
              arch(w),
              { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
            ]}
          />
        );
      })}
    </View>
  );
}

/** How far out each brass line goes round a doorway, and how plainly it shows. */
const RINGS = [
  [8, 0.62],
  [22, 0.34],
  [38, 0.2],
  [56, 0.11],
] as const;

/**
 * A stable doorway with fine brass lines round it, as if standing outside looking in. It goes in something with
 * `overflow: 'hidden'`, which cuts the lines off wherever it ends.
 */
export function Doorway({ width, children, style }: { width: number; children: React.ReactNode; style?: ViewStyle }) {
  const square = { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 };
  return (
    <View style={[{ width }, style]}>
      {RINGS.map(([out, strength]) => (
        <View
          key={out}
          aria-hidden
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: -out,
              right: -out,
              top: -out,
              bottom: 0,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderColor: `rgba(216, 193, 153, ${strength})`,
            },
            arch(width + out * 2),
            square,
          ]}
        />
      ))}
      <View style={[{ flexGrow: 1, overflow: 'hidden', backgroundColor: colors.forestDeep }, arch(width), square]}>
        {children}
      </View>
    </View>
  );
}

/**
 * The top of the home pages: the brand, a greeting by name, and one sentence saying what matters now. What's most often
 * wanted goes underneath (`children`). It's the yard's own colour, if it has chosen one.
 */
export function Hall({
  hello,
  name,
  eyebrow,
  note,
  children,
}: {
  /** "Good morning" */
  hello: string;
  name: string;
  eyebrow: string;
  note: string;
  children?: React.ReactNode;
}) {
  const wide = useWide();
  const focused = useIsFocused();
  useBarColour(colors.forest, focused && !wide);
  const words = (
    <View style={{ flexShrink: 1, maxWidth: 560 }}>
      <Text style={[{ fontFamily: fonts.sansMedium, fontSize: 13.5, lineHeight: 19, color: colors.brassPale }, lining]}>
        {eyebrow}
      </Text>
      <Text
        accessibilityRole="header"
        {...level(1)}
        style={[
          { fontFamily: fonts.serif, fontSize: wide ? 42 : 33, lineHeight: wide ? 52 : 41, color: colors.cream, marginTop: 4 },
          lining,
        ]}
      >
        {hello}, <Text style={{ fontFamily: fonts.serifItalic }}>{name}</Text>
      </Text>
      <Text
        style={[
          { fontFamily: fonts.sans, fontSize: 15.5, lineHeight: 24, color: colors.cream, opacity: 0.9, marginTop: 6 },
          lining,
        ]}
      >
        {note}
      </Text>
    </View>
  );
  return (
    <View
      style={{
        backgroundColor: colors.forest,
        paddingHorizontal: wide ? 40 : space.lg,
        paddingTop: wide ? 44 : 8,
        paddingBottom: wide ? 40 : 26,
        overflow: 'hidden',
      }}
    >
      {focused && <StatusBar style="light" />}
      {wide ? (
        <Arches width={300} height={330} style={{ right: 48 }} />
      ) : (
        // Mostly off the edge, and faint, as the greeting goes over it.
        <Arches width={250} strength={0.2} style={{ right: -92 }} />
      )}
      {!wide && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 46,
            gap: space.md,
            marginBottom: 22,
          }}
        >
          <BrandMark dark />
          <HeaderButtons dark />
        </View>
      )}
      <View style={{ width: '100%', maxWidth: wide ? 1080 : 760, alignSelf: wide ? 'flex-start' : 'center' }}>
        {words}
        {!!children && <View style={{ marginTop: wide ? 30 : 26 }}>{children}</View>}
      </View>
    </View>
  );
}
