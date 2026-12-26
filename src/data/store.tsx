import React, { createContext, useContext, useMemo, useState } from 'react';

import { hasServer } from '@/lib/supabase';
import { applyBrand } from '@/theme';
import { useLocalStore } from './localStore';
import { useRemoteStore } from './remoteStore';
import { setSampleYard } from './share';
import type { BaseStore, Store } from './storeTypes';
import type { Role, User } from './types';

export type { NewPerson, Result, Store, Tour, YardChoice } from './storeTypes';

/**
 * The app's data. Screens read `db` (the yard the person is signed in to) and change it with `mutate`.
 * With a server configured (src/lib/supabase.ts) everything is kept on the Hoof & Home server; without one the app
 * runs as the demo, saved on this device.
 */
const Ctx = createContext<Store | null>(null);

/** Who you look round the sample yard as (see seed.ts). */
const SAMPLE_YARD = 'y_willowbrook';
const SAMPLE_PEOPLE: Record<Role, string> = { yard: 'u_yard', staff: 'u_staff', owner: 'u_olivia' };
const EVERY_SAMPLE_PERSON = ['u_yard', 'u_staff', 'u_olivia', 'u_james', 'u_sophie'];

function Provide({ store, children }: { store: Store; children: React.ReactNode }) {
  // The yard's own colour, for everyone signed in to it; Hoof & Home green otherwise.
  applyBrand(store.me ? store.db.yard.brand?.colour : undefined);
  // The sample yard's codes don't work for anyone, so they can't be shared from it.
  setSampleYard(store.tour.on);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** No server: the whole app is the demo. Being signed in as one of the sample yard's people counts as looking round. */
function DemoProvider({ children }: { children: React.ReactNode }) {
  const demo = useLocalStore();
  const store = useMemo<Store>(
    () => ({
      ...demo,
      tour: {
        on: demo.db.yard.id === SAMPLE_YARD && !!demo.me && EVERY_SAMPLE_PERSON.includes(demo.me.id),
        start: (as) => demo.signIn(SAMPLE_PEOPLE[as], SAMPLE_YARD),
        end: demo.signOut,
      },
    }),
    [demo],
  );
  return <Provide store={store}>{children}</Provide>;
}

const LEAVE_FIRST = 'You’re looking round the sample yard. Leave it first, then set up or join your own.';

/**
 * The live app, with the sample yard to look round before signing up. The sample is the demo store kept in memory: while
 * it's open every screen reads and changes that, so nothing made up can reach the server.
 */
function ServerProvider({ children }: { children: React.ReactNode }) {
  const live = useRemoteStore();
  const sample = useLocalStore(false);
  const [touring, setTouring] = useState(false);
  // Logging out of the sample, or deleting its account, ends the look round too.
  const on = touring && !!sample.me;
  const store = useMemo<Store>(() => {
    const base: BaseStore = on
      ? {
          ...sample,
          joinYard: async () => ({ problem: LEAVE_FIRST }),
          createYard: async () => LEAVE_FIRST,
          signUp: async () => ({ problem: LEAVE_FIRST }),
        }
      : live;
    return {
      ...base,
      tour: {
        on,
        start: (as) => {
          // Fresh the first time; after that, changes made as one person are there for the next to see.
          if (!on) sample.resetDemo();
          sample.signIn(SAMPLE_PEOPLE[as], SAMPLE_YARD);
          setTouring(true);
        },
        end: () => {
          setTouring(false);
          sample.signOut();
        },
      },
    };
  }, [live, sample, on]);
  return <Provide store={store}>{children}</Provide>;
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
