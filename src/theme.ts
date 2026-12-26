import type { TextStyle } from 'react-native';

// Hoof & Home brand: Hunter Green, Warm Cream, Stone Taupe, Saddle Brown; Montserrat + Playfair Display.

export const colors = {
  // Brand palette (from the Hoof & Home brand guide)
  forest: '#1B3526', // Hunter Green — primary
  cream: '#F5E7D6', // Warm Cream
  taupe: '#B8A38C', // Stone Taupe
  saddle: '#7A4A34', // Saddle Brown — accent

  // Supporting tones built from the palette
  linen: '#F8F1E7', // page background (a lighter warm cream)
  paper: '#FDF9F3', // cards
  oat: '#EFE4D4', // subtle fills
  stone: '#DDD0BF', // hairline borders (light taupe)
  forestSoft: '#4B6152',
  moss: '#E1E7DC', // tinted green fill
  saddleSoft: '#F1E2D3',
  ink: '#1F2A22', // body text (near-black green)
  muted: '#675F54', // secondary text (at least 4.9:1 on every card colour, so it stays readable out on the yard)
  hint: '#786E60', // placeholders in boxes
  faint: '#A69986', // chevrons and decoration only: too pale for words
  rose: '#9E4A3F', // alerts (vet care, overdue)
  roseSoft: '#F4DFD8',
  white: '#FFFFFF',
};

/** The app colours a yard owner can choose from (Settings → About → Branding). The first is Hoof & Home's own. */
export const BRAND_COLOURS = [
  { name: 'Hunter green', hex: '#1B3526' },
  { name: 'Navy', hex: '#1E2F4F' },
  { name: 'Burgundy', hex: '#5A1F2B' },
  { name: 'Slate', hex: '#34414A' },
  { name: 'Plum', hex: '#4A2A45' },
  { name: 'Teal', hex: '#1F4A4A' },
  { name: 'Olive', hex: '#3F4A23' },
  { name: 'Saddle', hex: '#5C3A28' },
  { name: 'Black', hex: '#1C1C1C' },
] as const;

const DEFAULT_BRAND = { forest: colors.forest, forestSoft: colors.forestSoft, moss: colors.moss };

/** Mixes a hex colour with another (0 = all `a`, 1 = all `b`). */
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v + (y[i] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

/**
 * Switches the app's main colour to the yard's choice (or back to Hoof & Home green). Called while the app draws,
 * before any screen, so every screen picks it up.
 */
export function applyBrand(hex?: string) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex) || hex.toLowerCase() === DEFAULT_BRAND.forest.toLowerCase()) {
    Object.assign(colors, DEFAULT_BRAND);
    return;
  }
  colors.forest = hex;
  colors.forestSoft = mix(hex, '#FFFFFF', 0.25);
  colors.moss = mix(hex, '#F8F1E7', 0.86);
}

/** The files are in assets/fonts: Montserrat and Playfair Display, cut down to the letters the app needs. */
export const fonts = {
  serif: 'HoofHomeSerif_500Medium', // display headings (secondary typeface)
  serifItalic: 'HoofHomeSerif_400Regular_Italic',
  sans: 'Montserrat_400Regular', // primary typeface
  sansMedium: 'Montserrat_500Medium',
  sansBold: 'Montserrat_600SemiBold',
};

/**
 * Even, same-height figures. Playfair's own numerals step up and down like lower-case letters, which looks lovely in a
 * paragraph and untidy in a price.
 */
export const lining: TextStyle = { fontVariant: ['lining-nums'] };
/** As above, and every figure the same width, so columns of money line up. */
export const tabular: TextStyle = { fontVariant: ['lining-nums', 'tabular-nums'] };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 };

/** Soft shadows, in the brand's dark green rather than grey. */
export const shadow = {
  card: '0 1px 2px rgba(31, 42, 34, 0.04), 0 3px 10px rgba(31, 42, 34, 0.04)',
  hover: '0 2px 4px rgba(31, 42, 34, 0.06), 0 8px 22px rgba(31, 42, 34, 0.09)',
  float: '0 4px 12px rgba(31, 42, 34, 0.14), 0 16px 40px rgba(31, 42, 34, 0.18)',
  bar: '0 -2px 14px rgba(31, 42, 34, 0.05)',
};

/** Behind pop-ups. */
export const SCRIM = 'rgba(20, 32, 25, 0.46)';

/** From this width (a laptop, or a tablet on its side) the menu moves to the left and pages use more columns. */
export const WIDE = 1000;

// Soft coat colours used for horse avatars.
export const coatSwatches: Record<string, string> = {
  bay: '#7B4A2D',
  'dark bay': '#4A2C1C',
  chestnut: '#A4552B',
  grey: '#A8A49C',
  black: '#2E2A27',
  dun: '#C2A36B',
  palomino: '#D3B370',
  skewbald: '#B9875C',
  piebald: '#3C3836',
  roan: '#9C8A86',
  cremello: '#E7DCC2',
};

export function coatColour(colour: string): string {
  const key = colour.trim().toLowerCase();
  if (coatSwatches[key]) return coatSwatches[key];
  const hit = Object.keys(coatSwatches).find((k) => key.includes(k));
  return hit ? coatSwatches[hit] : colors.saddle;
}
