import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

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
import { signUpProblem } from './storeTypes';
import { FOR_GOOD, PRICE_FROM, REFERRAL_FREE_MONTHS, addMonths, earns, newPlan, oneMoreFree, priceOf } from './plan';
import type { Account, DB, User, Yard } from './types';
import type { BaseStore, NewPerson, Result, YardChoice } from './storeTypes';
import { dueForDeletion, endNotices } from './closing';
import { arenaHours, fixArticlePrefixes, formatDate, tidyVaccinations, today, uid } from './util';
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
  yardsOf,
} from './yards';

/**
 * The demo: many yards, each one object, saved on the device, plus the people who sign in. Used when the app isn't
 * connected to a server (see src/lib/supabase.ts); remoteStore.tsx is the server version of the same thing.
 */

const YARDS_KEY = 'hoofandhome:yards'; // the yard ids, in order
const yardKey = (id: string) => `hoofandhome:yard:${id}`; // one yard's data
const ACCOUNTS_KEY = 'hoofandhome:accounts';
const LEGACY_DB_KEY = 'hoofandhome:db'; // before many yards: the one sample yard
const ME_KEY = 'hoofandhome:me'; // { userId, yardId }, or a bare user id from older saves

type Session = { userId: string; yardId?: string };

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
    // Hoof & Home began to charge in 2027. Nobody pays for a sample, so its payments just carry on, a month at a time, and
    // what they come to is what they would for a yard that started today. Any other yard here before then is free for good.
    const sample = parsed.yard.id === 'y_willowbrook' ? seed().yard.plan! : undefined;
    if (!parsed.yard.plan && !sample) parsed.yard.subscription = { ...parsed.yard.subscription, freeUntil: FOR_GOOD };
    const plan = (parsed.yard.plan ??= sample ?? newPlan());
    if (sample && plan.state) Object.assign(plan, { price: sample.price, kept: sample.kept });
    while (plan.state === 'paying' && plan.next && plan.next < today()) plan.next = addMonths(plan.next, 1);
    // Arena hours were once typed in by hand, and could close before they opened.
    Object.assign(parsed.yard, arenaHours(parsed.yard));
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

/** Puts something about the yard's own plan in its owner's inbox. */
function tellYardOwner(d: DB, n: { key: string; title: string; body: string }) {
  for (const u of d.users.filter((x) => x.role === 'yard'))
    d.notifications.unshift({
      ...n,
      id: uid('n'),
      userId: u.id,
      kind: 'payment',
      at: new Date().toISOString(),
      href: '/yard-settings?tab=Subscription',
      read: false,
      delivered: false,
    });
}

/** A yard has made its first payment, so the one that told it about Hoof & Home gets its free months. */
function thankReferrer(d: DB, paid: Yard) {
  const theirs = d.yard.subscription?.referrals?.find((r) => r.yardId === paid.id && r.waiting);
  if (!theirs) return;
  const freeUntil = oneMoreFree(d.yard);
  delete theirs.waiting;
  d.yard.subscription!.freeUntil = freeUntil;
  if (d.yard.plan?.state === 'paying') d.yard.plan.next = freeUntil;
  tellYardOwner(d, {
    key: `referral-paid:${paid.id}`,
    title: `You’ve earned ${REFERRAL_FREE_MONTHS} months free`,
    body: `${paid.name} made its first payment. Yours are free until ${formatDate(freeUntil, { weekday: false, year: true })}.`,
  });
}

/** Whether a yard has made a payment yet. Setting it up in a free month doesn't count until the month's over. */
const hasPaid = (y: Yard) => !!y.plan?.since && y.plan.since <= today();

const emailTaken = (world: World, email: string) =>
  [...world.accounts, ...accountsFrom(world.yards)].some((a) => a.email.trim().toLowerCase() === email.trim().toLowerCase());

/** `keep`: saves everything on the device. Without it the sample yard is only ever in memory (looking round the live app). */
export function useLocalStore(keep = true): BaseStore {
  const [world, setWorld] = useState<World>(() => seedWorld());
  const [session, setSession] = useState<Session | undefined>();
  const [ready, setReady] = useState(!keep);
  const loaded = useRef(false);

  useEffect(() => {
    // Nothing is read from the device, and `loaded` stays false so nothing is saved to it either.
    if (!keep) return;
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
          // Horse owners whose notice has run out are taken out of the yard.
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
  }, [keep]);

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
            Object.assign(
              copy.users.find((x) => x.id === userId)!,
              { name, email, phone },
            );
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
  const join = (w: World, person: Account, code: string): { world: World; yardId: string; role: 'owner' | 'staff' } | string => {
    const found = joinTarget(w, code);
    if (!found) return 'No yard has that code. Check it with your yard owner; it’s not case sensitive.';
    const target = found.yard;
    if (target.users.some((u) => u.id === person.id)) return `You’re already part of ${target.yard.name}.`;
    const copy = structuredClone(target);
    addOwner(copy, person, found.role);
    return { world: { ...w, yards: w.yards.map((y) => (y === target ? copy : y)) }, yardId: copy.yard.id, role: found.role };
  };

  const signUp = useCallback(
    async (p: NewPerson, choice: YardChoice): Promise<Result> => {
      const person: Account = { id: uid('u'), name: p.name.trim(), email: p.email.trim(), phone: p.phone.trim() };
      const problem = signUpProblem(p, choice);
      if (problem) return { problem };
      if (emailTaken(world, person.email)) return { problem: 'There is already an account with that email. Log in instead.' };
      person.password = hashPassword(person.id, p.password);
      let next: World = { ...world, accounts: [...world.accounts, person] };
      let yard: string | undefined;
      let role: Result['role'];
      if ('code' in choice) {
        const r = join(next, person, choice.code);
        if (typeof r === 'string') return { problem: r };
        next = r.world;
        yard = r.yardId;
        role = r.role;
      } else if ('yardName' in choice) {
        const y = blankYard(next, choice.yardName, person);
        next = { ...next, yards: [...next.yards, y] };
        yard = y.yard.id;
        role = 'yard';
      }
      setWorld(next);
      setSession({ userId: person.id, yardId: yard });
      return { role };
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
    async (code: string): Promise<Result> => {
      if (!account) return { problem: 'Sign in first.' };
      const there = joinTarget(world, code)?.yard;
      const already = there?.users.find((u) => u.id === account.id);
      if (there && already) {
        setSession({ userId: account.id, yardId: there.yard.id });
        return { role: already.role, already: true };
      }
      const r = join(world, account, code);
      if (typeof r === 'string') return { problem: r };
      setWorld(r.world);
      setSession({ userId: account.id, yardId: r.yardId });
      return { role: r.role };
    },
    [world, account],
  );

  const createYard = useCallback(
    async (name: string): Promise<string | undefined> => {
      if (!account) return 'Sign in first.';
      if (!name.trim()) return 'Add the name of your yard.';
      const y = blankYard(world, name, account);
      setWorld({ ...world, yards: [...world.yards, y] });
      setSession({ userId: account.id, yardId: y.yard.id });
      return undefined;
    },
    [world, account],
  );

  const setYardCode = useCallback(
    async (code: string): Promise<string | undefined> => {
      const problem = codeProblem(world, code, yardId);
      if (problem) return problem;
      mutate((d) => {
        d.yard.code = normalizeCode(code);
      });
      return undefined;
    },
    [world, yardId, mutate],
  );

  const leaveYard = useCallback(async () => {
    if (!userId || !yardId) return {};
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
    return { next: next && { id: next.id, role: next.role } };
  }, [world, userId, yardId]);

  const deleteAccount = useCallback(async (): Promise<string | undefined> => {
    if (!userId) return 'Log in first.';
    const running = world.yards.filter((y) => !y.yard.closing && y.users.some((u) => u.id === userId && u.role === 'yard'));
    if (running.length) {
      return `You run ${running.map((y) => y.yard.name).join(' and ')}. Remove the yard first, in Yard settings under Your data, then delete your account.`;
    }
    setWorld((prev) => ({
      ...prev,
      yards: prev.yards.map((y) => {
        if (!y.users.some((u) => u.id === userId)) return y;
        const copy = structuredClone(y);
        removeFromYard(copy, userId, 'left');
        return copy;
      }),
      accounts: prev.accounts.filter((a) => a.id !== userId),
    }));
    setSession(undefined);
    return undefined;
  }, [world, userId]);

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
    async (email: string, password: string): Promise<Result> => {
      if (!email.trim() || !password) return { problem: 'Enter your email and password.' };
      const a = findAccount(world, email);
      if (!a || !passwordMatches(a, password))
        return { problem: 'That email and password don’t match. Check them, or reset your password.' };
      const first = yardsOf(world, a.id)[0];
      setSession({ userId: a.id, yardId: first?.id });
      return { role: first?.role };
    },
    [world],
  );

  const changePassword = useCallback(
    async (cur: string, next: string): Promise<string | undefined> => {
      if (!account) return 'Log in first.';
      if (!passwordMatches(account, cur)) return 'Your current password isn’t right.';
      const weak = passwordProblem(next);
      if (weak) return weak;
      setWorld((w) => saveAccount(w, { ...account, password: hashPassword(account.id, next) }));
      return undefined;
    },
    [account],
  );

  const resetPassword = useCallback(
    async (email: string, next: string): Promise<Result> => {
      const a = findAccount(world, email);
      if (!a) return { problem: 'No account has that email.' };
      const weak = passwordProblem(next);
      if (weak) return { problem: weak };
      setWorld((w) => saveAccount(w, { ...a, password: hashPassword(a.id, next) }));
      return { notice: 'Password changed. Log in with your new password.' };
    },
    [world],
  );

  // The demo has no email: the new password is set straight away, so there's no code to send.
  const sendResetCode = useCallback(async (): Promise<Result> => ({}), []);

  const applyCode = useCallback(
    async (raw: string): Promise<{ problem?: string; done?: string }> => {
      const code = normalizeCode(raw);
      const here = world.yards.find((y) => y.yard.id === yardId);
      if (!here || !code) return { problem: 'Type in a code.' };
      const referrer = world.yards.find((y) => y.yard.referralCode === code);
      if (!referrer) return { problem: 'That code isn’t recognised. Check it and try again.' };
      if (referrer.yard.id === here.yard.id) return { problem: 'That’s your own referral code. Share it with another yard.' };
      if (here.yard.subscription?.referredBy) return { problem: 'You’ve already used a referral code.' };
      const paid = hasPaid(here.yard);
      const earning = earns(here.yard, referrer.yard);
      setWorld((w) => ({
        ...w,
        yards: w.yards.map((y) => {
          if (y.yard.id !== here.yard.id && y.yard.id !== referrer.yard.id) return y;
          const copy = structuredClone(y);
          const s = { ...copy.yard.subscription };
          copy.yard.subscription = s;
          if (y.yard.id === here.yard.id) s.referredBy = referrer.yard.id;
          else {
            const waiting = earning || undefined;
            s.referrals = [...(s.referrals ?? []), { yardId: here.yard.id, name: here.yard.name, date: today(), waiting }];
            const reward = `When they make their first payment, your next ${REFERRAL_FREE_MONTHS} months are free. `;
            if (paid && earning) thankReferrer(copy, here.yard);
            else
              tellYardOwner(copy, {
                key: `referral:${here.yard.id}`,
                title: `${here.yard.name} used your code`,
                body: `${earning ? reward : ''}Thank you for spreading the word!`,
              });
          }
          return copy;
        }),
      }));
      return {
        done: earning
          ? `Thanks! ${referrer.yard.name} gets ${REFERRAL_FREE_MONTHS} months free${paid ? '' : ' when you make your first payment'}.`
          : `Thanks! We’ve told ${referrer.yard.name}.`,
      };
    },
    [world, yardId],
  );

  const openPlan = useCallback(
    async (what: 'pay' | 'manage'): Promise<{ problem?: string; done?: string }> => {
      if (what === 'manage')
        return { problem: 'This is a sample yard. On your own, this is where you change your card, see your receipts or stop.' };
      const here = world.yards.find((y) => y.yard.id === yardId);
      if (!here) return { problem: 'Open your yard first.' };
      const { freeUntil = '', referredBy } = here.yard.subscription ?? {};
      const since = [today(), PRICE_FROM, freeUntil].reduce((a, b) => (b > a ? b : a));
      setWorld((w) => ({
        ...w,
        yards: w.yards.map((y) => {
          if (y.yard.id !== yardId && y.yard.id !== referredBy) return y;
          const copy = structuredClone(y);
          if (y.yard.id === yardId) {
            const { price, kept, keepBy } = priceOf(copy);
            const next = since > today() ? since : addMonths(since, 1);
            copy.yard.plan = { on: true, state: 'paying', since, next, price, kept: kept || !!keepBy || undefined };
          } else if (since <= today()) thankReferrer(copy, here.yard);
          return copy;
        }),
      }));
      return { done: 'All set up. Thank you' };
    },
    [world, yardId],
  );

  const nothing = useCallback(() => {}, []); // for what only a server needs
  const settle = useCallback(async () => 0, []);
  const checkPlan = useCallback(async () => {}, []);

  const db = current ?? world.yards[0];
  const me = current?.users.find((u) => u.id === session?.userId);
  const myYards = useMemo(() => (account ? yardsOf(world, account.id) : []), [world, account]);

  return useMemo(
    () => ({
      ready,
      backend: 'demo' as const,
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
      sendResetCode,
      resetPassword,
      applyCode,
      checkPlan,
      openPlan,
      joinYard,
      createYard,
      setYardCode,
      leaveYard,
      deleteAccount,
      mutate,
      resetDemo,
      clearSyncProblem: nothing,
      tryAgain: nothing,
      settle,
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
      sendResetCode,
      resetPassword,
      applyCode,
      checkPlan,
      openPlan,
      joinYard,
      createYard,
      setYardCode,
      leaveYard,
      deleteAccount,
      mutate,
      resetDemo,
      nothing,
      settle,
    ],
  );
}
