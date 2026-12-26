import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { colors } from '@/theme';

const NAME = 'Hoof & Home';

/** Names the browser's tab after the page, so someone with a few open (or going back through them) can tell which is which. */
export function usePageTitle(title?: string) {
  const here = useIsFocused();
  useEffect(() => {
    if (Platform.OS === 'web' && here) document.title = title ? `${title} · ${NAME}` : NAME;
  }, [title, here]);
}

/** Matches the phone browser's own bar to a page that isn't cream at the top. */
export function useBarColour(colour: string) {
  const here = useIsFocused();
  useEffect(() => {
    if (Platform.OS !== 'web' || !here) return;
    const bar = document.querySelector('meta[name="theme-color"]');
    bar?.setAttribute('content', colour);
    return () => bar?.setAttribute('content', colors.linen);
  }, [colour, here]);
}
