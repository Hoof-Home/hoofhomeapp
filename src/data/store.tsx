import React, { createContext, useContext } from 'react';

import { hasServer } from '@/lib/supabase';
import { applyBrand } from '@/theme';
import { useLocalStore } from './localStore';
import { useRemoteStore } from './remoteStore';
import type { Store } from './storeTypes';
import type { User } from './types';

export type { NewPerson, Result, Store, YardChoice } from './storeTypes';

/**
 * The app's data. Screens read `db` (the yard the person is signed in to) and change it with `mutate`.
 * With a server configured (src/lib/supabase.ts) everything is kept on the Hoof & Home server; without one the app
 * runs as the demo, saved on this device.
 */
const Ctx = createContext<Store | null>(null);

function Provide({ store, children }: { store: Store; children: React.ReactNode }) {
  // The yard's own colour, for everyone signed in to it; Hoof & Home green otherwise.
  applyBrand(store.me ? store.db.yard.brand?.colour : undefined);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

function DemoProvider({ children }: { children: React.ReactNode }) {
  return <Provide store={useLocalStore()}>{children}</Provide>;
}

function ServerProvider({ children }: { children: React.ReactNode }) {
  return <Provide store={useRemoteStore()}>{children}</Provide>;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  return hasServer ? <ServerProvider>{children}</ServerProvider> : <DemoProvider>{children}</DemoProvider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

const SIGNED_OUT: User = { id: '', role: 'owner', name: '', email: '', phone: '' };

/** For screens that only make sense once signed in (the router keeps signed-out visitors on the welcome screen). */
export function useMe(): User {
  return useStore().me ?? SIGNED_OUT;
}
