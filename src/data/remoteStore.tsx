import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User as AuthUser } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { passwordProblem } from './auth';
import { setUploader } from './images';
import { forgetPictureLinks } from './pictureLinks';
import { PROMO_CODES, REFERRAL_FREE_MONTHS, YARD_FEE } from './plan';
import type { BaseStore, NewPerson, Result, YardChoice } from './storeTypes';
import { signUpProblem } from './storeTypes';
import { type Changes, type Positions, type Row, KINDS, diff, fromRows, isEmpty, settingsOf, toRows } from './sync';
import type { Account, DB, Role } from './types';
import { blankYard, normalizeCode, removeFromYard } from './yards';

/**
 * The app's data on the Hoof & Home server (Supabase). It works like the demo store, so screens don't need to know
 * which one they have: `db` is the yard the person is signed in to, and `mutate` changes it.
 *
 * A change shows straight away, then goes to the server as just the rows it touched (see sync.ts). The server checks
 * every change against the person's role (supabase/migrations); one it refuses, or one that can't be sent, is
 * undone by reloading the yard. When anyone else changes the yard, the server says so and the yard reloads.
 */

const YARD_KEY = 'hoofandhome:server-yard'; // the yard the person was last in, on this device
const PAGE = 1000; // the server's most rows per request

type Membership = { id: string; name: string; role: Role };
type Pending = { code: string } | { yardName: string } | null;

/** Stands in for the yard until one has loaded (screens always get a yard object). */
const EMPTY: DB = (() => {
  const d = blankYard({ yards: [], accounts: [] }, 'Hoof & Home', { id: '', name: '', email: '', phone: '' });
  d.users = [];
  d.stables = [];
  return d;
})();

const sb = () => {
  if (!supabase) throw new Error('No server configured');
  return supabase;
};

/** Makes the server's messages friendlier. */
function say(message: string | undefined): string {
  const m = message ?? '';
  if (/invalid login credentials/i.test(m)) return 'That email and password don’t match. Check them, or reset your password.';
  if (/email not confirmed/i.test(m)) return 'Confirm your email address first: open the link we emailed you, then log in.';
  if (/already registered|already been registered/i.test(m))
    return 'There is already an account with that email. Log in instead.';
  if (/token has expired|otp.*(invalid|expired)|invalid.*otp/i.test(m))
    return 'That code isn’t right or has run out. Ask for a new one.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
  if (/failed to fetch|network/i.test(m)) return 'Can’t reach Hoof & Home. Check your signal and try again.';
  return m || 'Something went wrong. Please try again.';
}

function accountOf(user: AuthUser): Account {
  const meta = (user.user_metadata ?? {}) as { name?: string; phone?: string };
  const email = user.email ?? '';
  return { id: user.id, name: meta.name || email.split('@')[0], email, phone: meta.phone ?? '' };
}

async function fetchMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await sb()
    .from('memberships')
    .select('yard_id, role, created_at')
    .eq('user_id', userId)
    .order('created_at');
  if (error) throw new Error(error.message);
  if (!data.length) return [];
  const { data: yards, error: e2 } = await sb()
    .from('yards')
    .select('id, name:settings->>name')
    .in(
      'id',
      data.map((m) => m.yard_id),
    );
  if (e2) throw new Error(e2.message);
  const names = new Map((yards as { id: string; name: string | null }[]).map((y) => [y.id, y.name ?? 'Your yard']));
  return data
    .filter((m) => names.has(m.yard_id))
    .map((m) => ({ id: m.yard_id, name: names.get(m.yard_id)!, role: m.role as Role }));
}

async function fetchYard(yardId: string): Promise<{ db: DB; positions: Positions }> {
  const rows: Row[] = [];
  const page = async (from: number): Promise<void> => {
    const { data, error } = await sb()
      .from('records')
      .select('kind, id, data, pos')
      .eq('yard_id', yardId)
      .order('kind')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data as Row[]));
    if (data.length === PAGE) await page(from + PAGE);
  };
  const [yard, codes] = await Promise.all([
    sb().from('yards').select('id, settings, former').eq('id', yardId).single(),
    sb().from('yard_codes').select('code, staff_code, referral_code').eq('yard_id', yardId).maybeSingle(),
    page(0),
  ]);
  if (yard.error) throw new Error(yard.error.message);
  return fromRows(yard.data, codes.data ?? null, rows);
}

/** Sends a change to the server: added and changed rows first (people first, a horse before its visits), then the
 * yard's settings, then removals (people last). Returns a problem, if the server refused any of it. */
async function send(yardId: string, c: Changes): Promise<string | undefined> {
  const kinds = [...KINDS.flatMap((k) => [k, `private_${k}`])];
  for (const kind of kinds) {
    const rows = c.upserts.filter((r) => r.kind === kind);
    if (!rows.length) continue;
    // Updates rows that are there and adds new ones (see supabase/migrations/20261217000000_save_records.sql).
    const { error } = await sb().rpc('save_records', {
      p_yard: yardId,
      p_rows: rows.map((r) => ({ kind: r.kind, id: r.id, data: r.data, pos: r.pos ?? null })),
    });
    if (error) return error.message;
  }
  if (c.settings) {
    const { error } = await sb().from('yards').update({ settings: c.settings }).eq('id', yardId);
    if (error) return error.message;
  }
  const order = [...new Set(c.deletes.map((d) => d.kind))];
  for (const kind of order) {
    const ids = c.deletes.filter((d) => d.kind === kind).map((d) => d.id);
    const { error } = await sb().from('records').delete().eq('yard_id', yardId).eq('kind', kind).in('id', ids);
    if (error) return error.message;
  }
  return undefined;
}

/** Sets up a new yard on the server for this person, who becomes its yard owner. Returns its id. */
async function makeYard(owner: Account, name: string): Promise<string> {
  const y = blankYard({ yards: [], accounts: [] }, name, owner);
  const { error } = await sb().rpc('create_yard', {
    p_id: y.yard.id,
    p_settings: settingsOf(y.yard),
    p_codes: { code: y.yard.code, staffCode: y.yard.staffCode, referralCode: y.yard.referralCode },
    p_records: toRows(y),
  });
  if (error) throw new Error(error.message);
  return y.yard.id;
}

/**
 * Where the confirm-your-email link comes back to: the log-in page of this app (the web page it's open on, or the
 * phone app). Supabase only uses it if it's in Authentication → URL Configuration → Redirect URLs; otherwise it
 * falls back to the Site URL there.
 */
function confirmedUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined')
    return `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}/login?confirmed=1`;
  return Linking.createURL('/login', { queryParams: { confirmed: '1' } });
}

export function useRemoteStore(): BaseStore {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [started, setStarted] = useState(false); // the saved sign-in (if any) has been restored and loaded
  const [bootedFor, setBootedFor] = useState<string | undefined>(); // the account whose yards have loaded
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [yardId, setYardId] = useState<string | undefined>();
  const [db, setDb] = useState<DB | undefined>();
  const [syncProblem, setSyncProblem] = useState<string | undefined>();

  const dbRef = useRef<DB | undefined>(undefined);
  const yardRef = useRef<string | undefined>(undefined);
  const positions = useRef<Positions>(new Map());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingWrites = useRef(0);
  const staleWhileWriting = useRef(false);
  const booting = useRef<{ id: string; done: Promise<Role | undefined> } | undefined>(undefined);

  const show = useCallback((id: string | undefined, next: DB | undefined, pos?: Positions) => {
    yardRef.current = id;
    dbRef.current = next;
    if (pos) positions.current = pos;
    setYardId(id);
    setDb(next);
  }, []);

  /** Loads a yard from the server and shows it. */
  const openYard = useCallback(
    async (id: string | undefined) => {
      if (!id) return show(undefined, undefined, new Map());
      const y = await fetchYard(id);
      show(id, y.db, y.positions);
      AsyncStorage.setItem(YARD_KEY, id).catch(() => {});
    },
    [show],
  );

  /** Reloads the current yard (after someone else changed it, or a change of ours was refused). */
  const refresh = useCallback(async () => {
    const id = yardRef.current;
    if (!id) return;
    if (pendingWrites.current > 0) {
      staleWhileWriting.current = true;
      return;
    }
    try {
      const y = await fetchYard(id);
      if (yardRef.current === id && pendingWrites.current === 0) show(id, y.db, y.positions);
    } catch {
      // No longer in this yard (removed by the yard owner, or the yard was closed): go to another one, if any.
      const uid = (await sb().auth.getUser()).data.user?.id;
      if (!uid) return;
      const ms = await fetchMemberships(uid).catch(() => undefined);
      if (!ms) return;
      setMemberships(ms);
      if (!ms.some((m) => m.id === id)) await openYard(ms[0]?.id).catch(() => show(undefined, undefined));
    }
  }, [openYard, show]);

  /** Queues a change for the server; changes go one at a time, in order. */
  const enqueue = useCallback(
    (id: string, c: Changes, after?: () => Promise<void>): Promise<string | undefined> => {
      pendingWrites.current++;
      const job = queue.current.then(async () => {
        let problem: string | undefined;
        try {
          problem = await send(id, c);
        } catch (e) {
          problem = e instanceof Error ? e.message : String(e);
        }
        if (!problem) {
          for (const r of c.upserts) if (typeof r.pos === 'number') positions.current.set(`${r.kind}:${r.id}`, r.pos);
          for (const d of c.deletes) positions.current.delete(`${d.kind}:${d.id}`);
          await after?.().catch(() => {});
        }
        pendingWrites.current--;
        if (problem) {
          setSyncProblem(`That change couldn’t be saved: ${say(problem)}`);
          staleWhileWriting.current = true;
        } else setSyncProblem(undefined);
        if (pendingWrites.current === 0 && staleWhileWriting.current) {
          staleWhileWriting.current = false;
          await refresh();
        }
        return problem;
      });
      queue.current = job;
      return job;
    },
    [refresh],
  );

  /** Runs once each time someone signs in: links people added by hand, finishes a sign-up, opens their yard. */
  const boot = useCallback(
    (user: AuthUser): Promise<Role | undefined> => {
      if (booting.current?.id === user.id) return booting.current.done;
      const done = (async () => {
        await sb().rpc('claim_invites');
        // A sign-up that had to wait for the email to be confirmed: join or set up the yard now.
        const pending = (user.user_metadata as { pending?: Pending } | undefined)?.pending;
        let preferred: string | undefined;
        if (pending && 'code' in pending) {
          const a = accountOf(user);
          const { data } = await sb().rpc('join_yard', { p_code: pending.code, p_name: a.name, p_phone: a.phone });
          preferred = (data as { yardId?: string } | null)?.yardId;
        } else if (pending && 'yardName' in pending) {
          preferred = await makeYard(accountOf(user), pending.yardName);
        }
        if (pending) await sb().auth.updateUser({ data: { pending: null } });
        const ms = await fetchMemberships(user.id);
        setMemberships(ms);
        const saved = preferred ?? (await AsyncStorage.getItem(YARD_KEY).catch(() => null));
        const pick = ms.find((m) => m.id === saved) ?? ms[0];
        await openYard(pick?.id);
        setBootedFor(user.id);
        return pick?.role;
      })();
      booting.current = { id: user.id, done };
      done.catch(() => {
        if (booting.current?.done === done) booting.current = undefined;
      });
      return done;
    },
    [openYard],
  );

  // Restore the saved sign-in, and follow sign-ins and sign-outs.
  useEffect(() => {
    let live = true;
    sb()
      .auth.getSession()
      .then(async ({ data }) => {
        const user = data.session?.user ?? null;
        if (!live) return;
        setAuthUser(user);
        if (user) await boot(user).catch(() => {});
      })
      .finally(() => live && setStarted(true));
    const { data: sub } = sb().auth.onAuthStateChange((event, session) => {
      setAuthUser(session?.user ?? null);
      if (event === 'SIGNED_OUT') {
        booting.current = undefined;
        forgetPictureLinks();
        setBootedFor(undefined);
        setMemberships([]);
        show(undefined, undefined, new Map());
      }
    });
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, [boot, show]);

  // Hear about changes to the yard from anyone else, and catch up when the app comes back to the front.
  useEffect(() => {
    if (!yardId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 400);
    };
    const channel = sb()
      .channel(`yard:${yardId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `yard_id=eq.${yardId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'yards', filter: `id=eq.${yardId}` }, soon)
      .subscribe();
    const app = AppState.addEventListener('change', (s) => s === 'active' && soon());
    return () => {
      clearTimeout(timer);
      app.remove();
      void sb().removeChannel(channel);
    };
  }, [yardId, refresh]);

  // Photos and documents go to the yard's folder on the server.
  useEffect(() => {
    setUploader(
      yardId
        ? async (bytes, mime) => {
            const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
            const path = `${yardId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
            // Every picture has its own name and never changes, so phones can keep it.
            const { error } = await sb()
              .storage.from('yard-files')
              .upload(path, bytes, { contentType: mime, cacheControl: '31536000' });
            if (error) throw new Error(say(error.message));
            return path;
          }
        : undefined,
    );
    return () => setUploader(undefined);
  }, [yardId]);

  const account = useMemo(() => (authUser && bootedFor === authUser.id ? accountOf(authUser) : undefined), [authUser, bootedFor]);
  const me = account && db ? db.users.find((u) => u.id === account.id) : undefined;

  const mutate = useCallback(
    (recipe: (draft: DB) => void) => {
      const id = yardRef.current;
      const before = dbRef.current;
      if (!id || !before) return;
      const after = structuredClone(before);
      recipe(after);
      const changes = diff(before, after, positions.current);
      if (isEmpty(changes)) return;
      dbRef.current = after;
      setDb(after);
      // A person's name, email and mobile follow them to every yard they're in.
      const uid = account?.id;
      const was = before.users.find((u) => u.id === uid);
      const now = after.users.find((u) => u.id === uid);
      const profileChanged = !!was && !!now && (was.name !== now.name || was.email !== now.email || was.phone !== now.phone);
      void enqueue(
        id,
        changes,
        profileChanged && now
          ? async () => {
              await sb().rpc('sync_profile', { p_name: now.name, p_email: now.email, p_phone: now.phone });
              await sb().auth.updateUser({ data: { name: now.name, phone: now.phone } });
            }
          : undefined,
      );
    },
    [enqueue, account?.id],
  );

  const afterJoining = useCallback(
    async (userId: string, id: string) => {
      setMemberships(await fetchMemberships(userId));
      await openYard(id);
    },
    [openYard],
  );

  const signUp = useCallback(
    async (p: NewPerson, choice: YardChoice): Promise<Result> => {
      const problem = signUpProblem(p, choice);
      if (problem) return { problem };
      const email = p.email.trim();
      const pending: Pending =
        'code' in choice ? { code: choice.code } : 'yardName' in choice ? { yardName: choice.yardName } : null;
      const { data, error } = await sb().auth.signUp({
        email,
        password: p.password,
        options: { data: { name: p.name.trim(), phone: p.phone.trim(), pending }, emailRedirectTo: confirmedUrl() },
      });
      if (error) return { problem: say(error.message) };
      if (!data.session || !data.user)
        return {
          notice: `Nearly there. We’ve emailed a link to ${email}: open it to confirm your address, then log in here.${
            pending ? ' Your yard will be ready when you do.' : ''
          }`,
        };
      try {
        const role = await boot(data.user);
        if ('code' in choice && !role)
          return { problem: 'Your account is made, but that yard code didn’t work. Try it again here.' };
        return { role };
      } catch (e) {
        return { problem: say(e instanceof Error ? e.message : undefined) };
      }
    },
    [boot],
  );

  const logIn = useCallback(
    async (email: string, password: string): Promise<Result> => {
      if (!email.trim() || !password) return { problem: 'Enter your email and password.' };
      const { data, error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) return { problem: say(error?.message) };
      try {
        return { role: await boot(data.user) };
      } catch (e) {
        return { problem: say(e instanceof Error ? e.message : undefined) };
      }
    },
    [boot],
  );

  const signOut = useCallback(() => {
    void sb().auth.signOut();
  }, []);

  const switchYard = useCallback(
    (id: string) => {
      openYard(id).catch((e) => setSyncProblem(say(e instanceof Error ? e.message : undefined)));
    },
    [openYard],
  );

  const joinYard = useCallback(
    async (code: string): Promise<Result> => {
      if (!account) return { problem: 'Log in first.' };
      if (!code.trim()) return { problem: 'Type in your yard code.' };
      const { data, error } = await sb().rpc('join_yard', { p_code: code, p_name: account.name, p_phone: account.phone });
      if (error) return { problem: say(error.message) };
      const r = data as { problem?: string; yardId?: string; role?: Role };
      if (r.problem || !r.yardId) return { problem: r.problem ?? say(undefined) };
      await afterJoining(account.id, r.yardId);
      return { role: r.role };
    },
    [account, afterJoining],
  );

  const createYard = useCallback(
    async (name: string): Promise<string | undefined> => {
      if (!account) return 'Log in first.';
      if (!name.trim()) return 'Add the name of your yard.';
      try {
        await afterJoining(account.id, await makeYard(account, name));
        return undefined;
      } catch (e) {
        return say(e instanceof Error ? e.message : undefined);
      }
    },
    [account, afterJoining],
  );

  const leaveYard = useCallback(async () => {
    const id = yardRef.current;
    const before = dbRef.current;
    if (!account || !id || !before) return undefined;
    const after = structuredClone(before);
    removeFromYard(after, account.id, 'left');
    const problem = await enqueue(id, diff(before, after, positions.current));
    if (problem) return undefined;
    const ms = await fetchMemberships(account.id);
    setMemberships(ms);
    const next = ms.find((m) => m.id !== id);
    await openYard(next?.id);
    return next && { id: next.id, role: next.role };
  }, [account, enqueue, openYard]);

  const deleteAccount = useCallback(async (): Promise<string | undefined> => {
    if (!account) return 'Log in first.';
    const { data, error } = await sb().rpc('delete_my_account');
    if (error) return say(error.message);
    if (data) return data as string;
    await sb().auth.signOut();
    return undefined;
  }, [account]);

  const setYardCode = useCallback(
    async (code: string): Promise<string | undefined> => {
      const id = yardRef.current;
      if (!id) return 'Open your yard first.';
      const { data, error } = await sb().rpc('set_yard_code', { p_yard: id, p_code: code, p_which: 'code' });
      if (error) return say(error.message);
      if (data) return data as string;
      await refresh();
      return undefined;
    },
    [refresh],
  );

  const changePassword = useCallback(
    async (cur: string, next: string): Promise<string | undefined> => {
      if (!account) return 'Log in first.';
      const weak = passwordProblem(next);
      if (weak) return weak;
      const check = await sb().auth.signInWithPassword({ email: account.email, password: cur });
      if (check.error) return 'Your current password isn’t right.';
      const { error } = await sb().auth.updateUser({ password: next });
      return error ? say(error.message) : undefined;
    },
    [account],
  );

  const sendResetCode = useCallback(async (email: string): Promise<Result> => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return { problem: 'Enter the email address you log in with.' };
    const { error } = await sb().auth.resetPasswordForEmail(email.trim());
    if (error) return { problem: say(error.message) };
    return {
      notice: `If there’s an account for ${email.trim()}, we’ve emailed it a 6-digit code. Enter it below with your new password.`,
    };
  }, []);

  const resetPassword = useCallback(
    async (email: string, next: string, code?: string): Promise<Result> => {
      if (!code?.trim()) return { problem: 'Enter the 6-digit code from the email.' };
      const weak = passwordProblem(next);
      if (weak) return { problem: weak };
      const { data, error } = await sb().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
      if (error || !data.user) return { problem: say(error?.message) };
      const set = await sb().auth.updateUser({ password: next });
      if (set.error) return { problem: say(set.error.message) };
      return { role: await boot(data.user), notice: 'Password changed.' };
    },
    [boot],
  );

  const applyCode = useCallback(
    async (raw: string): Promise<{ problem?: string; done?: string }> => {
      const code = normalizeCode(raw);
      const id = yardRef.current;
      const here = dbRef.current;
      if (!id || !here || !code) return { problem: 'Type in a code.' };
      const promo = PROMO_CODES[code];
      if (promo) {
        if (YARD_FEE === 0)
          return { problem: 'Your yard is free to set up right now, so there’s nothing for a promo code to take off.' };
        if (here.yard.subscription?.paid)
          return { problem: 'Your yard fee is already paid, so a promo code has nothing to take off.' };
        mutate((d) => {
          d.yard.subscription = { ...d.yard.subscription, promo: code };
        });
        return { done: `${code} applied: ${promo.label}.` };
      }
      const { data, error } = await sb().rpc('apply_referral', { p_yard: id, p_code: code, p_months: REFERRAL_FREE_MONTHS });
      if (error) return { problem: say(error.message) };
      await refresh();
      return data as { problem?: string; done?: string };
    },
    [mutate, refresh],
  );

  const current = db ?? EMPTY;
  const yards = useMemo(() => (db ? [db] : []), [db]);
  const noop = useCallback(() => {}, []);
  const clearSyncProblem = useCallback(() => setSyncProblem(undefined), []);

  return useMemo(
    () => ({
      ready: started,
      backend: 'server' as const,
      db: current,
      yards,
      accounts: [],
      me,
      account,
      myYards: account ? memberships : [],
      signIn: noop,
      signOut,
      switchYard,
      signUp,
      logIn,
      changePassword,
      sendResetCode,
      resetPassword,
      applyCode,
      joinYard,
      createYard,
      setYardCode,
      leaveYard,
      deleteAccount,
      mutate,
      resetDemo: noop,
      syncProblem,
      clearSyncProblem,
    }),
    [
      started,
      current,
      yards,
      me,
      account,
      memberships,
      noop,
      signOut,
      switchYard,
      signUp,
      logIn,
      changePassword,
      sendResetCode,
      resetPassword,
      applyCode,
      joinYard,
      createYard,
      setYardCode,
      leaveYard,
      deleteAccount,
      mutate,
      syncProblem,
      clearSyncProblem,
    ],
  );
}
