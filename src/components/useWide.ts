import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

import { WIDE } from '@/theme';

/** Whether there's room for the menu down the side and more than one column. */
export function useWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}

/** Set round anything drawn in the narrower column of a wide screen, so it lays itself out as it would on a phone. */
export const Narrow = createContext(false);

/** Whether this part of the page has the room of a wide screen. */
export function useRoomy(): boolean {
  const wide = useWide();
  return useContext(Narrow) ? false : wide;
}
