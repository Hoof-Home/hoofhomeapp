import { Platform, type ViewStyle } from 'react-native';

/** What a pressable tells its style: pressed everywhere, plus hovered and focused on a computer. */
export type Press = { pressed: boolean; hovered?: boolean; focused?: boolean };

/** Lets colours, shadows and presses ease on the web (the apps animate presses themselves). */
export const eased = (
  Platform.OS === 'web'
    ? { transitionProperty: 'background-color, border-color, box-shadow, opacity, transform', transitionDuration: '140ms' }
    : null
) as ViewStyle | null;

/** The gentle give of anything tapped. */
export const pressedStyle: ViewStyle = { transform: [{ scale: 0.985 }], opacity: 0.88 };

/** No mouse or keyboard ring on boxes that draw their own. */
export const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : null) as object | null;
