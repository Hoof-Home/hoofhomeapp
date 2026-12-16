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
