import { Platform } from 'react-native';

/**
 * Has the browser keep the web app itself, so it opens from a phone's home screen with no signal. public/sw.js does the
 * keeping. (The phone apps don't need it, and neither does working on the app, where it would only get in the way.)
 */
export async function keepApp() {
  if (Platform.OS !== 'web' || __DEV__ || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register(`${process.env.EXPO_BASE_URL ?? ''}/sw.js`);
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage({ keep: performance.getEntriesByType('resource').map((file) => file.name) });
  } catch {
    // Some browsers don't allow it, such as in private windows. The app still works; it just needs signal to open.
  }
}
