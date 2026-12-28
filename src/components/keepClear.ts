import { useFocusEffect } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** What's fixed to the bottom of the page on show, and how tall it is. */
const bars = new Map<object, number>();
const watching = new Set<() => void>();
const tell = () => watching.forEach((w) => w());
const watch = (w: () => void) => {
  watching.add(w);
  return () => {
    watching.delete(w);
  };
};
const tallest = () => Math.max(0, ...bars.values());

/**
 * For something fixed to the bottom of a page: its Save button, or the box you type a message in. Give this to its
 * onLayout, and while the page is on show the short messages ("Saved") sit above it instead of covering it.
 */
export function useKeepClear() {
  const [bar] = useState(() => ({}));
  const [height, setHeight] = useState(0);
  useFocusEffect(
    useCallback(() => {
      bars.set(bar, height);
      tell();
      return () => {
        bars.delete(bar);
        tell();
      };
    }, [bar, height]),
  );
  return useCallback((e: LayoutChangeEvent) => setHeight(Math.round(e.nativeEvent.layout.height)), []);
}

/** How much of the bottom of the page is taken up. */
export const useTakenUp = () => useSyncExternalStore(watch, tallest, () => 0);
