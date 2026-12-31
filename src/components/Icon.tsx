import { Platform, Text } from 'react-native';

import { colors, fonts } from '@/theme';

import { FILL, ICONS, LIGHT, REGULAR, SOLID } from './icons';

export type IconName = (typeof ICONS)[number];

/** From this size up an icon is drawn in fine lines. Smaller ones are firmer, so they don't fade away. */
const FINE_FROM = 20;

/**
 * An icon, from the app's own font (assets/fonts/README.md says how to add one). The words beside it, or its button's
 * label, say what it means, so screen readers leave it out.
 */
export function Icon({
  name,
  size = 18,
  color = colors.ink,
  solid,
}: {
  name: IconName;
  size?: number;
  color?: string;
  /** Filled in, for the page you're on. Only some come solid: SOLID in icons.ts. */
  solid?: boolean;
}) {
  // They're drawn with a little air round them, so they're set slightly larger to look the size asked for.
  const s = Math.round(size * 1.12);
  const start = solid && SOLID.includes(name) ? FILL : size >= FINE_FROM ? LIGHT : REGULAR;
  return (
    <Text
      aria-hidden
      allowFontScaling={false}
      selectable={false}
      style={[{ fontFamily: fonts.icons, fontSize: s, lineHeight: s, width: s, textAlign: 'center', color }, flat]}
    >
      {String.fromCharCode(start + ICONS.indexOf(name))}
    </Text>
  );
}

/** Android adds room above and below letters, which would push an icon off centre. */
const flat = Platform.OS === 'android' ? { includeFontPadding: false } : null;
