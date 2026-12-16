import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  DB_VERSION,
  DEFAULT_CHECKLIST,
  DEFAULT_PRICE_ITEMS,
  SEED_ARENAS,
  STAFF_USER,
  seed,
  seedBookings,
  seedLessons,
} from './seed';
import { hashPassword, passwordMatches, passwordProblem } from './auth';
import { PROMO_CODES, REFERRAL_FREE_MONTHS, YARD_FEE, addMonths } from './plan';
import { applyBrand } from '@/theme';
import type { Account, DB, Role, User } from './types';
import { dueForDeletion, endNotices } from './closing';
import { fixArticlePrefixes, tidyVaccinations, today, uid } from './util';
import {
  type World,
  accountsFrom,
  addOwner,
  blankYard,
  codeProblem,
  normalizeCode,
  removeFromYard,
  seedWorld,
  joinTarget,
  makeStaffCode,
  yardsOf,
} from './yards';

/**
 * Demo data store: many yards, each one object, saved on the device, plus the people who sign in.
 * Screens read `db` (the yard the person is signed in to) and change it with `mutate`. When a real backend
 * (e.g. Supabase) is added, this file is the one place that changes.
 */

const YARDS_KEY = 'hoofandhome:yards'; // the yard ids, in order
const yardKey = (id: string) => `hoofandhome:yard:${id}`; // one yard's data
const ACCOUNTS_KEY = 'hoofandhome:accounts';
const LEGACY_DB_KEY = 'hoofandhome:db'; // before many yards: the one sample yard
const ME_KEY = 'hoofandhome:me'; // { userId, yardId }, or a bare user id from older saves

type Session = { userId: string; yardId?: string };
export type NewPerson = { name: string; email: string; phone: string; password: string };
export type YardChoice = { yardName: string } | { code: string } | { later: true };

type Store = {
  ready: boolean;
  /** The yard the person is signed in to. */
  db: DB;
  /** Every yard on this device (the demo's stand-in for the server). */
  yards: DB[];
  accounts: Account[];
  /** The person's record in the current yard, with their role there. */
  me: User | undefined;
  /** The person signed in, even before they've joined a yard. */
  account: Account | undefined;
  /** The yards the signed-in person belongs to. */
  myYards: { id: string; name: string; role: Role }[];
  signIn: (userId: string, yardId?: string) => void;
  signOut: () => void;
  switchYard: (yardId: string) => void;
  /** Makes an account and either joins a yard by code, sets up a new yard, or leaves it for later. Returns a problem, if any. */
  signUp: (person: NewPerson, choice: YardChoice) => string | undefined;
  /** The signed-in person joins a yard as a horse owner. Returns a problem, if any. */
  joinYard: (code: string) => string | undefined;
  /** The signed-in person sets up a new yard of their own. */
  createYard: (name: string) => void;
  /** The signed-in person leaves the yard they're in. Returns the yard they move to, if they're in another. */
  leaveYard: () => { id: string; role: Role } | undefined;
  /** Changes the current yard's joining code. Returns a problem, if any. */
  setYardCode: (code: string) => string | undefined;
  mutate: (recipe: (draft: DB) => void) => void;
  resetDemo: () => void;
  /** Signs in with email and password. Returns a problem, or where to go next. */
  logIn: (email: string, password: string) => { problem?: string; role?: Role };
  /** The signed-in person changes their password. Returns a problem, if any. */
  changePassword: (current: string, next: string) => string | undefined;
  /** Forgotten password: sets a new one for the account with this email (a real server would email a link). */
  resetPassword: (email: string, next: string) => string | undefined;
  /** Applies a promo code or another yard's referral code to the current yard. */
  applyCode: (code: string) => { problem?: string; done?: string };
};

const Ctx = createContext<Store | null>(null);

/** Brings a yard saved by an older version of the app up to date. Undefined if it's too old or broken to read. */
function upgradeYard(parsed: DB): DB | undefined {
  // Version 2 had no lessons: keep everything the person changed and add the lesson diary.
  if (parsed.version === 2) {
    parsed.lessons = seedLessons(today());
    parsed.yard = {
      ...parsed.yard,
      lessonPrice: 35,
      instructor: parsed.users.find((u) => u.role === 'yard')?.name ?? '',
    };
    parsed.version = 3;
  }
  // Version 3 let owners book the arena. Now only the yard blocks arena time, across three named arenas.
  if (parsed.version === 3) {
    parsed.yard = { ...parsed.yard, arenas: SEED_ARENAS, lessonArena: 'Indoor arena' };
    parsed.bookings = seedBookings(today());
    parsed.version = 4;
  }
  // Version 4 had no notifications or care requests.
  if (parsed.version === 4) {
    parsed.notifications = [];
    parsed.careRequests = [];
    if (!parsed.users.some((u) => u.role === 'staff')) parsed.users.splice(1, 0, STAFF_USER);
    // The price list gained categories and the basic clipping and grooming items.
    for (const s of parsed.services) s.category ??= 'Extras';
    for (const item of DEFAULT_PRICE_ITEMS) {
      if (!parsed.services.some((s) => s.name.toLowerCase() === item.name.toLowerCase())) {
        parsed.services.push({ ...item, id: parsed.services.some((s) => s.id === item.id) ? `${item.id}_2` : item.id });
      }
    }
    parsed.version = DB_VERSION;
  }
  if (parsed.version === DB_VERSION) {
    // Barns came after version 5: older saves get one barn per existing stable block.
    if (!parsed.yard.barns) parsed.yard.barns = [...new Set(parsed.stables.map((s) => s.block))];
    fixArticlePrefixes(parsed);
    // Staff invites came later: older yards get a staff code.
    parsed.yard.staffCode ||= `STAFF-${Math.floor(100000 + Math.random() * 900000)}`;
    parsed.yard.referralCode ||= `HH-${Math.floor(100000 + Math.random() * 900000)}`;
    for (const h of parsed.horses) {
      // A newer jab of the same vaccine clears the older one's overdue booster.
      tidyVaccinations(h);
    }
    // "Saddler" visits became "Saddle fitter".
    for (const v of parsed.visits) if ((v.kind as string) === 'Saddler') v.kind = 'Saddle fitter';
    // Winter and summer turnout came later: sample horses pick up their sample routine.
    if (parsed.horses.some((h) => !h.turnoutWinter && !h.turnoutSummer)) {
      const sample = seed().horses;
      for (const h of parsed.horses) {
        const x = sample.find((y) => y.id === h.id);
        if (x && !h.turnoutWinter && !h.turnoutSummer) {
          h.turnoutWinter = x.turnoutWinter;
          h.turnoutSummer = x.turnoutSummer;
        }
      }
    }
    // Worming came later: sample horses pick up their sample worming record.
    if (parsed.horses.some((h) => !h.worming)) {
      const sample = seed().horses;
      for (const h of parsed.horses) h.worming ??= sample.find((y) => y.id === h.id)?.worming ?? { wec: false };
    }
    // Emergency contacts became name and number, for owners and for each horse.
    {
      const sample = seed();
      for (const u of parsed.users) {
        if (!u.emergency && u.emergencyContact) {
          const [name, phone = ''] = u.emergencyContact.split('·').map((x) => x.trim());
          u.emergency = { name, phone };
        }
      }
      for (const h of parsed.horses) h.emergency ??= sample.horses.find((y) => y.id === h.id)?.emergency;
      parsed.yard.payment ??= sample.yard.payment;
    }
    // Tack notes became a peg number: sample horses pick up their sample peg.
    {
      const sample = seed().horses;
      for (const h of parsed.horses) h.tack.peg ??= sample.find((y) => y.id === h.id)?.tack.peg ?? '';
    }
    // Hay and haylage became tick boxes (a horse can have both).
    for (const h of parsed.horses) {
      const f = h.feeding.forage as unknown;
      if (typeof f === 'string') h.feeding.forage = [f as 'Hay' | 'Haylage'];
    }
    // Bedding came later: sample horses pick up their sample bedding.
    if (parsed.horses.some((h) => !h.bedding)) {
      const sample = seed().horses;
      for (const h of parsed.horses) {
        const x = sample.find((y) => y.id === h.id);
        h.bedding ??= x?.bedding ?? [];
        h.beddingOther ??= x?.beddingOther;
      }
    }
    // Contacts came later too: sample horses pick up their sample vet, farrier and physio.
    if (parsed.horses.some((h) => !h.contacts)) {
      const sample = seed().horses;
      for (const h of parsed.horses) h.contacts ??= sample.find((x) => x.id === h.id)?.contacts ?? {};
    }
    // Yards gained an id and a joining code when the app grew to many yards. Older saves held just the sample yard.
    parsed.yard.id ||= 'y_willowbrook';
    parsed.yard.code ||= 'WILLOWBROOK';
    // The new-owner checklist came later.
    parsed.yard.checklist ??= DEFAULT_CHECKLIST.map((c) => ({ ...c }));
    return parsed;
  }
  return undefined;
}
function readSession(raw: string | null, world: World): Session | undefined {
  if (!raw) return undefined;
  let s: Session;
  try {
    s = raw.startsWith('{') ? (JSON.parse(raw) as Session) : { userId: raw };
  } catch {
    return undefined;
  }
  if (!s.yardId || !world.yards.some((y) => y.yard.id === s.yardId && y.users.some((u) => u.id === s.userId))) {
    s.yardId = world.yards.find((y) => y.users.some((u) => u.id === s.userId))?.yard.id;
  }
  return s;
}

const emailTaken = (world: World, email: string) =>
  [...world.accounts, ...accountsFrom(world.yards)].some((a) => a.email.trim().toLowerCase() === email.trim().toLowerCase());

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [world, setWorld] = useState<World>(() => seedWorld());
  const [session, setSession] = useState<Session | undefined>();
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    (async () => {
      let w: World | undefined;
      try {
        const ids = JSON.parse((await AsyncStorage.getItem(YARDS_KEY)) ?? 'null') as string[] | null;
        if (ids?.length) {
          const raws = await Promise.all(ids.map((id) => AsyncStorage.getItem(yardKey(id))));
          const read = raws.flatMap((r) => {
            const y = r ? upgradeYard(JSON.parse(r) as DB) : undefined;
            return y ? [y] : [];
          });
          // Horse owners whose 7-day notice period is over are taken out of the yard.
          for (const y of read) endNotices(y);
          // A yard removed from Hoof & Home more than 7 days ago: its data is deleted for good.
          const gone = read.filter((y) => dueForDeletion(y));
          await Promise.all(gone.map((y) => AsyncStorage.removeItem(yardKey(y.yard.id)).catch(() => {})));
          const yards = read.filter((y) => !gone.includes(y));
          if (gone.length) await AsyncStorage.setItem(YARDS_KEY, JSON.stringify(yards.map((y) => y.yard.id))).catch(() => {});
          if (yards.length) {
            const saved = JSON.parse((await AsyncStorage.getItem(ACCOUNTS_KEY)) ?? 'null') as Account[] | null;
            const accounts = saved ?? [];
            for (const a of accountsFrom(yards)) if (!accounts.some((x) => x.id === a.id)) accounts.push(a);
            w = { yards, accounts };
          }
        } else {
          // Saved before there were many yards: keep that yard and add the second sample yard alongside it.
          const legacy = await AsyncStorage.getItem(LEGACY_DB_KEY);
          const y = legacy ? upgradeYard(JSON.parse(legacy) as DB) : undefined;
          if (y) {
            const sample = seedWorld();
            const yards = [y, ...sample.yards.filter((x) => x.yard.id !== y.yard.id)];
            w = { yards, accounts: accountsFrom(yards) };
          }
        }
      } catch {
        // Corrupt storage: fall back to the sample yards.
      }
      const world = w ?? seedWorld();
      if (w) setWorld(w);
      setSession(readSession(await AsyncStorage.getItem(ME_KEY).catch(() => null), world));
      loaded.current = true;
      setReady(true);
    })();
  }, []);

  // Save each yard on its own, so a change in one doesn't rewrite them all.
  const savedYards = useRef(new Map<string, DB>());
  useEffect(() => {
    if (!loaded.current) return;
    const ids = world.yards.map((y) => y.yard.id);
    AsyncStorage.setItem(YARDS_KEY, JSON.stringify(ids)).catch(() => {});
    AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(world.accounts)).catch(() => {});
    for (const y of world.yards) {
      if (savedYards.current.get(y.yard.id) === y) continue;
      savedYards.current.set(y.yard.id, y);
      AsyncStorage.setItem(yardKey(y.yard.id), JSON.stringify(y)).catch(() => {});
    }
  }, [world]);

  useEffect(() => {
    if (!loaded.current) return;
    if (session) AsyncStorage.setItem(ME_KEY, JSON.stringify(session)).catch(() => {});
    else AsyncStorage.removeItem(ME_KEY).catch(() => {});
  }, [session]);

  const yardId = session?.yardId;
  const userId = session?.userId;
  const current = world.yards.find((y) => y.yard.id === yardId);

  const mutate = useCallback(
    (recipe: (draft: DB) => void) => {
      setWorld((prev) => {
        let mine: User | undefined;
        const yards = prev.yards.map((y) => {
          if (y.yard.id !== yardId) return y;
          const draft = structuredClone(y);
          recipe(draft);
          mine = draft.users.find((u) => u.id === userId);
          return draft;
        });
        // A person's name, email and mobile follow them to every yard they're in.
        const a = prev.accounts.find((x) => x.id === userId);
        if (!mine || !a || (a.name === mine.name && a.email === mine.email && a.phone === mine.phone)) return { ...prev, yards };
        const { name, email, phone } = mine;
        return {
          accounts: prev.accounts.map((x) => (x === a ? { ...x, name, email, phone } : x)),
          yards: yards.map((y) => {
            const u = y.users.find((x) => x.id === userId);
            if (y.yard.id === yardId || !u || (u.name === name && u.email === email && u.phone === phone)) return y;
            const copy = structuredClone(y);
            Object.assign(copy.users.find((x) => x.id === userId)!, { name, email, phone });
            return copy;
          }),
        };
      });
    },
    [yardId, userId],
  );

  const signIn = useCallback((userId: string, yard?: string) => setSession({ userId, yardId: yard }), []);
  const signOut = useCallback(() => setSession(undefined), []);
  const switchYard = useCallback((id: string) => setSession((s) => (s ? { ...s, yardId: id } : s)), []);

  /** Adds a person to a yard (by code) inside a world being changed. */
  const join = (w: World, person: Account, code: string): { world: World; yardId: string } | string => {
    const found = joinTarget(w, code);
    if (!found) return "No yard has that code. Check it with your yard owner; it's not case sensitive.";
    const target = found.yard;
    if (target.users.some((u) => u.id === person.id)) return `You're already part of ${target.yard.name}.`;
    const copy = structuredClone(target);
    addOwner(copy, person, found.role);
    return { world: { ...w, yards: w.yards.map((y) => (y === target ? copy : y)) }, yardId: copy.yard.id };
  };

  const signUp = useCallback(
    (p: NewPerson, choice: YardChoice) => {
      const person: Account = { id: uid('u'), name: p.name.trim(), email: p.email.trim(), phone: p.phone.trim() };
      if (!person.name) return 'Add your name.';
      if (!/^\S+@\S+\.\S+$/.test(person.email)) return 'Add an email address, like name@example.com.';
      if (emailTaken(world, person.email)) return 'There is already an account with that email. Log in instead.';
      const weak = passwordProblem(p.password);
      if (weak) return `Password: ${weak}`;
      person.password = hashPassword(person.id, p.password);
      let next: World = { ...world, accounts: [...world.accounts, person] };
      let yard: string | undefined;
      if ('code' in choice) {
        const r = join(next, person, choice.code);
        if (typeof r === 'string') return r;
        next = r.world;
        yard = r.yardId;
      } else if ('yardName' in choice) {
        if (!choice.yardName.trim()) return 'Add the name of your yard.';
        const y = blankYard(next, choice.yardName, person);
        next = { ...next, yards: [...next.yards, y] };
        yard = y.yard.id;
      }
      setWorld(next);
      setSession({ userId: person.id, yardId: yard });
      return undefined;
    },
    [world],
  );

  // People the yard owner added by hand have a yard record but no account yet: their first yard record stands in.
  const account = useMemo(
    () =>
      userId
        ? (world.accounts.find((a) => a.id === userId) ?? accountsFrom(world.yards).find((a) => a.id === userId))
        : undefined,
    [world, userId],
  );

  const joinYard = useCallback(
    (code: string) => {
      if (!account) return 'Sign in first.';
      const r = join(world, account, code);
      if (typeof r === 'string') return r;
      setWorld(r.world);
      setSession({ userId: account.id, yardId: r.yardId });
      return undefined;
    },
    [world, account],
  );

  const createYard = useCallback(
    (name: string) => {
      if (!account || !name.trim()) return;
      const y = blankYard(world, name, account);
      setWorld({ ...world, yards: [...world.yards, y] });
      setSession({ userId: account.id, yardId: y.yard.id });
    },
    [world, account],
  );

  const setYardCode = useCallback(
    (code: string) => {
      const problem = codeProblem(world, code, yardId);
      if (problem) return problem;
      mutate((d) => {
        d.yard.code = normalizeCode(code);
      });
      return undefined;
    },
    [world, yardId, mutate],
  );

  const leaveYard = useCallback(() => {
    if (!userId || !yardId) return undefined;
    setWorld((prev) => ({
      ...prev,
      yards: prev.yards.map((y) => {
        if (y.yard.id !== yardId) return y;
        const copy = structuredClone(y);
        removeFromYard(copy, userId, 'left');
        return copy;
      }),
    }));
    const next = yardsOf(world, userId).find((y) => y.id !== yardId);
    setSession({ userId, yardId: next?.id });
    return next && { id: next.id, role: next.role };
  }, [world, userId, yardId]);

  const resetDemo = useCallback(() => {
    const w = seedWorld();
    savedYards.current.clear();
    setWorld(w);
    setSession((s) => (s ? readSession(JSON.stringify({ userId: s.userId }), w) : s));
  }, []);

  /** Every account, including people the yard owner added by hand (who have a yard record but no saved account yet). */
  const findAccount = (w: World, email: string) => {
    const e = email.trim().toLowerCase();
    return [...w.accounts, ...accountsFrom(w.yards)].find((a) => a.email.trim().toLowerCase() === e);
  };
  /** Saves a change to an account, adding it to the saved list if it was only a yard record until now. */
  const saveAccount = (w: World, a: Account): World => ({
    ...w,
    accounts: w.accounts.some((x) => x.id === a.id) ? w.accounts.map((x) => (x.id === a.id ? a : x)) : [...w.accounts, a],
  });

  const logIn = useCallback(
    (email: string, password: string) => {
      if (!email.trim() || !password) return { problem: 'Enter your email and password.' };
      const a = findAccount(world, email);
      if (!a || !passwordMatches(a, password))
        return { problem: "That email and password don't match. Check them, or reset your password." };
      const first = yardsOf(world, a.id)[0];
      setSession({ userId: a.id, yardId: first?.id });
      return { role: first?.role };
    },
    [world],
  );

  const changePassword = useCallback(
    (cur: string, next: string) => {
      if (!account) return 'Log in first.';
      if (!passwordMatches(account, cur)) return "Your current password isn't right.";
      const weak = passwordProblem(next);
      if (weak) return weak;
      setWorld((w) => saveAccount(w, { ...account, password: hashPassword(account.id, next) }));
      return undefined;
    },
    [account],
  );

  const resetPassword = useCallback(
    (email: string, next: string) => {
      const a = findAccount(world, email);
      if (!a) return 'No account has that email.';
      const weak = passwordProblem(next);
      if (weak) return weak;
      setWorld((w) => saveAccount(w, { ...a, password: hashPassword(a.id, next) }));
      return undefined;
    },
    [world],
  );

  const applyCode = useCallback(
    (raw: string): { problem?: string; done?: string } => {
      const code = normalizeCode(raw);
      const here = world.yards.find((y) => y.yard.id === yardId);
      if (!here || !code) return { problem: 'Type in a code.' };
      const sub = here.yard.subscription;
      const promo = PROMO_CODES[code];
      if (promo) {
        if (YARD_FEE === 0)
          return { problem: "Your yard is free to set up right now, so there's nothing for a promo code to take off." };
        if (sub?.paid) return { problem: 'Your yard fee is already paid, so a promo code has nothing to take off.' };
        mutate((d) => {
          d.yard.subscription = { ...d.yard.subscription, promo: code };
        });
        return { done: `${code} applied: ${promo.label}.` };
      }
      const referrer = world.yards.find((y) => y.yard.referralCode === code);
      if (!referrer) return { problem: "That code isn't recognised. Check it and try again." };
      if (referrer.yard.id === here.yard.id) return { problem: "That's your own referral code. Share it with another yard." };
      if (sub?.referredBy) return { problem: "You've already used a referral code." };
      const today = new Date().toISOString().slice(0, 10);
      setWorld((w) => ({
        ...w,
        yards: w.yards.map((y) => {
          if (y.yard.id === here.yard.id) {
            const copy = structuredClone(y);
            copy.yard.subscription = { ...copy.yard.subscription, referredBy: referrer.yard.id };
            return copy;
          }
          if (y.yard.id !== referrer.yard.id) return y;
          const copy = structuredClone(y);
          const s = { ...copy.yard.subscription };
          const from = s.freeUntil && s.freeUntil > today ? s.freeUntil : today;
          s.freeUntil = addMonths(from, REFERRAL_FREE_MONTHS);
          s.referrals = [...(s.referrals ?? []), { yardId: here.yard.id, name: here.yard.name, date: today }];
          copy.yard.subscription = s;
          for (const u of copy.users.filter((x) => x.role === 'yard'))
            copy.notifications.unshift({
              id: uid('n'),
              userId: u.id,
              kind: 'join',
              key: `referral:${here.yard.id}`,
              title: `${here.yard.name} used your referral code`,
              body: `You've earned ${REFERRAL_FREE_MONTHS} months free, until ${s.freeUntil}. Thank you for spreading the word!`,
              at: new Date().toISOString(),
              href: '/yard-settings?tab=Subscription',
              read: false,
              delivered: false,
            });
          return copy;
        }),
      }));
      return { done: `Thanks! ${referrer.yard.name} referred you, and they've earned ${REFERRAL_FREE_MONTHS} months free.` };
    },
    [world, yardId, mutate],
  );

  const db = current ?? world.yards[0];
  const me = current?.users.find((u) => u.id === session?.userId);
  // The yard's own colour, for everyone signed in to it; Hoof & Home green otherwise.
  applyBrand(me ? current?.yard.brand?.colour : undefined);
  const myYards = useMemo(() => (account ? yardsOf(world, account.id) : []), [world, account]);

  const value = useMemo(
    () => ({
      ready,
      db,
      yards: world.yards,
      accounts: world.accounts,
      me,
      account,
      myYards,
      signIn,
      signOut,
      switchYard,
      signUp,
      logIn,
      changePassword,
      resetPassword,
      applyCode,
      joinYard,
      createYard,
      setYardCode,
      leaveYard,
      mutate,
      resetDemo,
    }),
    [
      ready,
      db,
      world,
      me,
      account,
      myYards,
      signIn,
      signOut,
      switchYard,
      signUp,
      logIn,
      changePassword,
      resetPassword,
      applyCode,
      joinYard,
      createYard,
      setYardCode,
      leaveYard,
      mutate,
      resetDemo,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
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
