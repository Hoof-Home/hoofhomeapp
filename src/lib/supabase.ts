import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/**
 * The connection to the Hoof & Home server (Supabase). It's only made when both values are set, in .env.local for
 * development or as EAS environment variables for builds (see the README). Without them the app runs as the demo,
 * with everything saved on the device.
 *
 * Both values are meant to be public: the database's row level security (supabase/migrations) decides who sees what.
 * Never put the database password or a secret key here.
 */
// Just the project's address: the dashboard's "Data API" page shows it with /rest/v1/ on the end, which would break
// sign-in, so anything after the host (and stray spaces) is dropped.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/^(https?:\/\/[^/]+).*$/, '$1') || undefined;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || undefined;

/** Seconds to wait for an answer before giving up on a request. A photo takes longer to send. */
const LONGEST = 45;
const LONGEST_PHOTO = 180;

/**
 * Asks the server, but not for ever: when a phone moves from wifi to 4G, or into a barn, a request can be left waiting
 * for an answer that will never come. Whoever asked can then try again.
 */
const patiently: typeof fetch = (input, init) => {
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const photo = init?.method === 'POST' && address.includes('/storage/v1/object/yard-files/');
  const stop = new AbortController();
  // Not cleared when the answer starts: the rest of it can get stuck too. Stopping a finished request does nothing.
  setTimeout(() => stop.abort(), (photo ? LONGEST_PHOTO : LONGEST) * 1000);
  init?.signal?.addEventListener('abort', () => stop.abort());
  return fetch(input, { ...init, signal: stop.signal });
};

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          // AsyncStorage is already in the app and works in Expo Go, the apps and on the web.
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
        global: { fetch: patiently },
      })
    : null;

export const hasServer = supabase !== null;

// Keep the sign-in fresh only while the app is open (Supabase's advice for phones).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/**
 * The signal may be back, so let the sign-in be renewed straight away if it needs it. After a renewal fails, Supabase
 * waits a minute before it will try another, which is a long time to stand in a yard looking at yesterday's jobs.
 */
export function signalBack() {
  if (supabase) (supabase.auth as unknown as { lastRefreshFailure: unknown }).lastRefreshFailure = null;
}
