import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RealtimeChannel, User as AuthUser } from '@supabase/supabase-js';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { signalBack } from '@/lib/supabase';
import { passwordProblem } from './auth';
import { noticesUp } from './closing';
import { setUploader } from './images';
import { GOOD_SIGNAL, NoSignal, type Signal, makeKeeper } from './keeper';
import { forgetLastSeen, forgetUnsent, keepInvite, keepLastSeen, keepUnsent, readLastSeen, readUnsent } from './lastSeen';
import { forgetPictureLinks } from './pictureLinks';
import { REFERRAL_FREE_MONTHS } from './plan';
import {
  type Membership,
  type Seen,
  accountOf,
  askPlan,
  claimInvites,
  endNotices,
  confirmedUrl,
  loadYard,
  isLater,
  joinWith,
  makeYard,
  planPage,
  say,
  sb,
  sendChange,
  signedIn,
  syncProfile,
  untimed,
  why,
  yardsOf,
} from './server';
import type { BaseStore, NewPerson, Result, YardChoice } from './storeTypes';
import { signUpProblem } from './storeTypes';
import { same } from './sync';
import type { Account, DB } from './types';
import { blankYard, normalizeCode, removeFromYard } from './yards';

/**
 * The app's data on the Hoof & Home server (Supabase). It works like the demo store, so screens don't need to know
 * which one they have: `db` is the yard the person is signed in to, and `mutate` changes it.
 *
 * - The app opens on what it showed last time (lastSeen.ts) and catches up with the server behind it.
 * - A change shows straight away, then goes to the server as just the rows it touched, or waits for signal (keeper.ts).
 *   The server checks every change against the person's role (server.ts); one it refuses is taken back.
 * - When anyone else changes the yard, the server says so and the yard loads again.
 */

const YARD_KEY = 'hoofandhome:server-yard'; // the yard the person was last in, on this device
const TRY_AFTER = [3, 6, 12, 20, 30]; // seconds between tries to open the app with no signal and nothing to show
const WHO = 300; // milliseconds to find out who is signed in before showing the yard they had open last
const SETTLE = 5; // seconds to let the last changes go before doing something that would drop them
const PLAN_EVERY = 10; // minutes before asking again how the yard's own payments stand
const STRIPE_FOR = 60; // minutes after they go to Stripe's page that it's worth asking each time they're back

type Pending = { code: string } | { yardName: string } | null;

/** Everything the screens can see. */
type View = {
  /** There's something to show: the person's yard, or the welcome page if nobody's signed in. */
  ready: boolean;
  /** Signed in, but the server can't be reached and there's nothing kept on the device. */
  stuck: boolean;
  account?: Account;
  yards: Membership[];
  db?: DB;
  signal: Signal;
  problem?: string;
};

const NOBODY: View = { ready: true, stuck: false, yards: [], signal: GOOD_SIGNAL };

/** Stands in for the yard until one has loaded (screens always get a yard object). */
const EMPTY: DB = (() => {
  const d = blankYard({ yards: [], accounts: [] }, 'Hoof & Home', { id: '', name: '', email: '', phone: '' });
  d.users = [];
  d.stables = [];
  return d;
})();

const web = Platform.OS === 'web' && typeof window !== 'undefined';

/** The connection to the server. `update` tells the screens when something they show has changed. */
function connect(update: (patch: Partial<View>) => void) {
  let account: Account | undefined;
  let yards: Membership[] = [];
  let seen: Seen = new Map();
  let visit = 0; // goes up when someone signs out, so anything still on its way for them is dropped
  let entering: { id: string; done: Promise<Result> } | undefined;
  let wake: (() => void) | undefined; // stops waiting and tries to open the app again now

  const me = () => yards.find((y) => y.id === keeper.yard())?.role;

  /* ---------- The yard on the screen ---------- */

  const keeper = makeKeeper({
    load: async (yardId) => {
      await signedIn();
      let y = await loadYard(yardId);
      // Someone's notice has run out since the app was opened. If it's this person's, the yard won't load: see check.
      if (noticesUp(y.db) && (await endNotices())) y = await loadYard(yardId);
      if (keeper.yard() === yardId) seen = y.seen;
      return y;
    },
    send: async (yardId, rows, change) => {
      const user = await signedIn();
      for (const r of rows.upserts) if (untimed(r.kind)) sent.set(`${r.kind}:${r.id}`, Date.now());
      const no = await sendChange(yardId, rows, seen, me());
      if (!no) void syncProfile(change, user.id).catch(() => {});
      return no && say(no);
    },
    check: async (yardId) => {
      const user = await signedIn();
      const now = await yardsOf(user.id);
      yards = now;
      update({ yards });
      if (now.some((m) => m.id === yardId)) return;
      // Taken out of it by the yard owner, or it has closed: go to another one, if they have one.
      const name = keeper.db()?.yard.name;
      void forgetLastSeen();
      await openYard(now[0]?.id);
      update({ problem: `You’re no longer in ${name}. If you weren’t expecting that, ask the yard.` });
    },
    show: (db) => {
      update({ db });
      keepSoon();
    },
    signal: (signal) => update({ signal }),
    keep: (unsent) => void (account && keepUnsent(account.id, unsent)),
    refused: (no) => update({ problem: `Your last change couldn’t be saved. ${no}` }),
  });

  /** Keeps what's showing on the device, a moment after it settles. */
  let keeping: ReturnType<typeof setTimeout> | undefined;
  const keepNow = () => {
    clearTimeout(keeping);
    keeping = undefined;
    const [db, at] = [keeper.db(), keeper.heard()];
    if (account && db && at) void keepLastSeen({ account, yards, db, at });
  };
  const keepSoon = () => {
    keeping ??= setTimeout(keepNow, 1500);
  };

  async function openYard(id: string | undefined): Promise<void> {
    if (!id) {
      keeper.close();
      attach(undefined);
      update({ db: undefined });
      return;
    }
    const mine = visit;
    const y = await loadYard(id);
    const unsent = account ? (await readUnsent(account.id)).filter((u) => u.yard === id) : [];
    if (mine !== visit) return;
    seen = y.seen;
    keeper.open(id, y, unsent);
    attach(id);
    AsyncStorage.setItem(YARD_KEY, id).catch(() => {});
    void checkPlan();
  }

  /* ---------- What the yard pays us ---------- */

  let planAsked = { yard: '', at: 0 };
  let toStripe = 0; // when they last went to Stripe's page from here
  let checking = Promise.resolve();

  const since = (at: number) => (Date.now() - at) / 60_000;

  /** Loads the yard again if its payments aren't as they were. Only the yard owner is told. */
  async function askNow(fresh: boolean): Promise<void> {
    const id = keeper.yard();
    if (!id || me() !== 'yard') return;
    const now = fresh || since(toStripe) < STRIPE_FOR;
    if (!now && planAsked.yard === id && since(planAsked.at) < PLAN_EVERY) return;
    planAsked = { yard: id, at: Date.now() };
    try {
      const plan = await askPlan(id, now);
      if (!plan || keeper.yard() !== id || same(plan, keeper.db()?.yard.plan)) return;
      toStripe = 0;
      await keeper.refresh();
    } catch {
      planAsked.at = 0; // no signal: next time, then
    }
  }

  /** One at a time, so that whoever is waiting to hear gets an answer from after they asked. */
  function checkPlan(fresh = false): Promise<void> {
    checking = checking.then(() => askNow(fresh));
    return checking;
  }

  /* ---------- Hearing about changes from everyone else ---------- */

  let channel: RealtimeChannel | undefined;
  let hearing: ReturnType<typeof setTimeout> | undefined;

  /** Rows we've heard have changed, and when: `kind:id` to the server's time, or nothing if it was taken away. */
  const news = new Map<string, string | undefined>();
  /** Rows we've just sent that the server doesn't give us a time for (see sendChange), so we know them when we hear them. */
  const sent = new Map<string, number>();

  /**
   * The server tells everyone about each change, including whoever made it. Ours are here already, so only something new
   * is worth loading the yard again for.
   */
  const listen = () => {
    clearTimeout(hearing);
    hearing = setTimeout(() => {
      // Ours may not have come back yet to say when they were saved.
      if (keeper.busy()) return listen();
      const fresh = [...news].some(([key, at]) => (at ? isLater(at, seen.get(key)) : seen.has(key)));
      news.clear();
      if (fresh) void keeper.refresh();
    }, 400);
  };

  /** Follows a yard: its changes, and where its photos go. */
  function attach(id: string | undefined) {
    if (channel) void sb().removeChannel(channel);
    channel = undefined;
    clearTimeout(hearing);
    news.clear();
    sent.clear();
    if (!id) return setUploader(undefined);

    let missed = false;
    type Heard = { yard_id?: string; kind?: string; id?: string; updated_at?: string; updated_by?: string };
    const heard = (p: { table: string; eventType: string; new: Heard; old: Heard }) => {
      const row = { ...p.old, ...p.new };
      if (row.yard_id && row.yard_id !== id) return;
      const key = p.table === 'yards' ? 'yard' : `${row.kind}:${row.id}`;
      const mine = row.updated_by === account?.id && Date.now() - (sent.get(key) ?? 0) < 10_000;
      if (mine) return;
      news.set(key, p.eventType === 'DELETE' ? undefined : (row.updated_at ?? new Date().toISOString()));
      listen();
    };
    channel = sb()
      .channel(`yard:${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `yard_id=eq.${id}` }, heard)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'yards', filter: `id=eq.${id}` }, heard)
      .subscribe((status) => {
        // Back after losing touch: catch up with whatever we didn't hear.
        if (status === 'SUBSCRIBED' && missed) void keeper.catchUp();
        missed = status !== 'SUBSCRIBED';
      });

    setUploader(async (bytes, mime) => {
      const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
      const path = `${id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
      // Every picture has its own name and never changes, so phones can keep it.
      const { error } = await sb()
        .storage.from('yard-files')
        .upload(path, bytes, { contentType: mime, cacheControl: '31536000' });
      if (error) throw new Error(say(error.message));
      return path;
    });
  }

  /* ---------- Coming in and going out ---------- */

  /** Once each time someone signs in: links people added by hand, finishes a sign-up, and opens their yard. */
  function enter(user: AuthUser): Promise<Result> {
    if (entering?.id === user.id) return entering.done;
    // Someone else's yard is showing: this device was kept signed in as them.
    if (account && account.id !== user.id) clear();
    const mine = visit;
    const done = (async (): Promise<Result> => {
      const who = accountOf(user);
      const [added, ended, first, last] = await Promise.all([
        claimInvites(),
        endNotices(),
        yardsOf(user.id),
        AsyncStorage.getItem(YARD_KEY).catch(() => null),
      ]);
      // A sign-up that had to wait for the email to be confirmed: join or set up the yard now.
      const pending = (user.user_metadata as { pending?: Pending } | undefined)?.pending;
      let joined: string | undefined;
      let wrongCode: string | undefined;
      if (pending && 'code' in pending) {
        const r = await joinWith(pending.code, who);
        if ('problem' in r) wrongCode = pending.code;
        else {
          joined = r.yardId;
          void keepInvite(pending.code, joined);
        }
      } else if (pending && 'yardName' in pending) joined = await makeYard(who, pending.yardName);
      if (pending) await sb().auth.updateUser({ data: { pending: null } });
      const now = added || ended || pending ? await yardsOf(user.id) : first;
      if (mine !== visit) return {};

      const wanted = joined ?? keeper.yard() ?? last;
      const pick = now.find((m) => m.id === wanted) ?? now[0];
      account = who;
      yards = now;
      // It may be on the screen already, from last time.
      if (!pick || pick.id !== keeper.yard()) await openYard(pick?.id);
      if (mine !== visit) return {};
      update({ account, yards, ready: true, stuck: false });
      keepSoon();
      void checkPlan();
      return pick ? { role: pick.role } : { wrongCode };
    })();
    entering = { id: user.id, done };
    done.catch(() => {
      if (entering?.done === done) entering = undefined;
    });
    return done;
  }

  /** Nobody is signed in on this device any more. */
  function clear() {
    visit++;
    entering = undefined;
    account = undefined;
    yards = [];
    clearTimeout(keeping);
    keeping = undefined;
    keeper.close();
    attach(undefined);
    forgetPictureLinks();
    void forgetLastSeen();
    update({ ...NOBODY, account: undefined, db: undefined, problem: undefined });
  }

  /** Opens the app: at once if there's a copy of what it showed last, and as soon as the server answers if not. */
  async function begin() {
    const mine = visit;
    // The device knows at once who's signed in, unless that needs renewing: then it takes signal, so it isn't waited for.
    const [last, who] = await Promise.all([
      readLastSeen(),
      Promise.race([sb().auth.getSession(), new Promise<undefined>((go) => setTimeout(go, WHO))]),
    ]);
    if (mine !== visit) return;
    const theirs = !who || who.error || who.data.session?.user.id === last?.account.id;
    if (last && !theirs) void forgetLastSeen();
    if (last && theirs && !account) {
      const unsent = (await readUnsent(last.account.id)).filter((u) => u.yard === last.db.yard.id);
      if (mine !== visit) return;
      ({ account, yards } = last);
      keeper.openCopy(last.db.yard.id, last.db, last.at, unsent);
      attach(last.db.yard.id);
      if (web && navigator.onLine === false) keeper.offline();
      update({ account, yards, ready: true });
    }
    for (let n = 0; mine === visit; n++) {
      const { data, error } = await sb().auth.getSession();
      if (mine !== visit) return;
      // Nobody has signed in here, or they were logged out while the app was closed.
      if (!data.session && !error) return clear();
      try {
        if (!data.session) throw new NoSignal();
        await enter(data.session.user);
        return;
      } catch {
        if (mine !== visit) return;
        if (!keeper.yard()) update({ stuck: true });
      }
      await new Promise<void>((go) => {
        const timer = setTimeout(go, TRY_AFTER[Math.min(n, TRY_AFTER.length - 1)] * 1000);
        wake = () => {
          clearTimeout(timer);
          go();
        };
      });
    }
  }

  /** The signal may be back, or the app is in front of someone again. */
  const tryAgain = () => {
    signalBack();
    wake?.();
    if (keeper.yard()) void keeper.catchUp();
    void checkPlan();
  };
  /** An iPhone opens Stripe on top of an app that's on the home screen, so closing it doesn't count as coming back. */
  const backFromStripe = () => {
    if (toStripe) void checkPlan();
  };

  function start() {
    const { data: sub } = sb().auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') clear();
      // A new name or email, perhaps changed on another device.
      else if (session?.user && session.user.id === account?.id) {
        const now = accountOf(session.user);
        if (now.name === account.name && now.email === account.email && now.phone === account.phone) return;
        account = now;
        update({ account });
      }
    });
    void begin();
    const app = AppState.addEventListener('change', (s) => (s === 'active' ? tryAgain() : keepNow()));
    const lost = () => keeper.offline();
    if (web) {
      window.addEventListener('online', tryAgain);
      window.addEventListener('offline', lost);
      window.addEventListener('focus', backFromStripe);
    }
    // Makes way for a new connection, if the app has to be put back together after something went wrong: Supabase won't
    // follow the same yard twice. Changes still to be sent are kept on the device, so the new one picks them up.
    return () => {
      visit++;
      entering = undefined;
      clearTimeout(keeping);
      keeper.close();
      attach(undefined);
      sub.subscription.unsubscribe();
      app.remove();
      if (web) {
        window.removeEventListener('online', tryAgain);
        window.removeEventListener('offline', lost);
        window.removeEventListener('focus', backFromStripe);
      }
    };
  }

  /* ---------- What the screens can do ---------- */

  const afterJoining = async (yardId: string) => {
    if (!account) return;
    yards = await yardsOf(account.id);
    update({ yards });
    await openYard(yardId);
  };

  const changeYard = async (id: string) => {
    // Anything still to be sent goes first: only the open yard's changes are looked after.
    if (await keeper.settle(SETTLE)) throw new NoSignal();
    await openYard(id);
  };

  const actions = {
    signIn: () => {},
    resetDemo: () => {},
    tryAgain,
    mutate: keeper.change,
    settle: () => keeper.settle(SETTLE),
    clearSyncProblem: () => update({ problem: undefined }),

    signUp: async (p: NewPerson, choice: YardChoice): Promise<Result> => {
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
        return await enter(data.user);
      } catch (e) {
        return { problem: why(e) };
      }
    },

    logIn: async (email: string, password: string): Promise<Result> => {
      if (!email.trim() || !password) return { problem: 'Enter your email and password.' };
      const { data, error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) return { problem: say(error?.message) };
      try {
        return await enter(data.user);
      } catch (e) {
        return { problem: why(e) };
      }
    },

    /** On this device only: logging out of the yard's computer shouldn't log out the phone in your pocket. */
    signOut: () => {
      void forgetUnsent();
      void sb().auth.signOut({ scope: 'local' });
    },

    switchYard: (id: string) => {
      changeYard(id).catch((e) => update({ problem: why(e) }));
    },

    joinYard: async (code: string): Promise<Result> => {
      if (!account) return { problem: 'Log in first.' };
      if (!code.trim()) return { problem: 'Type in your yard code.' };
      try {
        if (await keeper.settle(SETTLE)) throw new NoSignal();
        const r = await joinWith(code, account);
        if ('problem' in r) return r;
        void keepInvite(code, r.yardId);
        if (r.yardId !== keeper.yard()) await afterJoining(r.yardId);
        return { role: r.role, already: r.already };
      } catch (e) {
        return { problem: why(e) };
      }
    },

    createYard: async (name: string): Promise<string | undefined> => {
      if (!account) return 'Log in first.';
      if (!name.trim()) return 'Add the name of your yard.';
      try {
        if (await keeper.settle(SETTLE)) throw new NoSignal();
        await afterJoining(await makeYard(account, name));
        return undefined;
      } catch (e) {
        return why(e);
      }
    },

    leaveYard: async () => {
      const id = keeper.yard();
      if (!account || !id) return {};
      const leaver = account.id;
      const no = await keeper.ask((d) => removeFromYard(d, leaver, 'left'));
      if (no) return { problem: say(no) };
      try {
        yards = await yardsOf(leaver);
        const next = yards.find((m) => m.id !== id);
        await openYard(next?.id);
        update({ yards });
        return { next: next && { id: next.id, role: next.role } };
      } catch (e) {
        return { problem: why(e) };
      }
    },

    deleteAccount: async (): Promise<string | undefined> => {
      if (!account) return 'Log in first.';
      const { data, error } = await sb().rpc('delete_my_account');
      if (error) return say(error.message);
      if (data) return data as string;
      void forgetUnsent();
      await sb().auth.signOut({ scope: 'local' });
      return undefined;
    },

    setYardCode: async (code: string): Promise<string | undefined> => {
      const id = keeper.yard();
      if (!id) return 'Open your yard first.';
      const { data, error } = await sb().rpc('set_yard_code', { p_yard: id, p_code: code, p_which: 'code' });
      if (error) return say(error.message);
      if (data) return data as string;
      await keeper.refresh();
      return undefined;
    },

    changePassword: async (cur: string, next: string): Promise<string | undefined> => {
      if (!account) return 'Log in first.';
      const weak = passwordProblem(next);
      if (weak) return weak;
      const check = await sb().auth.signInWithPassword({ email: account.email, password: cur });
      if (check.error)
        return /invalid/i.test(check.error.message) ? 'Your current password isn’t right.' : say(check.error.message);
      const { error } = await sb().auth.updateUser({ password: next });
      return error ? say(error.message) : undefined;
    },

    sendResetCode: async (email: string): Promise<Result> => {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return { problem: 'Enter the email address you log in with.' };
      const { error } = await sb().auth.resetPasswordForEmail(email.trim());
      if (error) return { problem: say(error.message) };
      return {
        notice: `If there’s an account for ${email.trim()}, we’ve emailed it a 6-digit code. Enter it below with your new password.`,
      };
    },

    resetPassword: async (email: string, next: string, code?: string): Promise<Result> => {
      if (!code?.trim()) return { problem: 'Enter the 6-digit code from the email.' };
      const weak = passwordProblem(next);
      if (weak) return { problem: weak };
      const { data, error } = await sb().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
      if (error || !data.user) return { problem: say(error?.message) };
      const set = await sb().auth.updateUser({ password: next });
      if (set.error) return { problem: say(set.error.message) };
      try {
        return { ...(await enter(data.user)), notice: 'Password changed.' };
      } catch (e) {
        return { problem: why(e) };
      }
    },

    applyCode: async (raw: string): Promise<{ problem?: string; done?: string }> => {
      const code = normalizeCode(raw);
      const id = keeper.yard();
      if (!id || !code) return { problem: 'Type in a code.' };
      const { data, error } = await sb().rpc('apply_referral', { p_yard: id, p_code: code, p_months: REFERRAL_FREE_MONTHS });
      if (error) return { problem: say(error.message) };
      await keeper.refresh();
      return data as { problem?: string; done?: string };
    },

    checkPlan,

    openPlan: async (what: 'pay' | 'manage') => {
      const id = keeper.yard();
      if (!id || !web) return { problem: 'Open your yard first.' };
      try {
        const r = await planPage(id, what);
        if (!r.url) {
          await checkPlan(true);
          return r;
        }
        toStripe = Date.now();
        window.location.assign(r.url);
        return { leaving: true };
      } catch (e) {
        return { problem: why(e) };
      }
    },
  };

  return { start, actions };
}

export function useRemoteStore(): BaseStore {
  const [view, setView] = useState<View>({ ...NOBODY, ready: false });
  const [live] = useState(() => connect((patch) => setView((v) => ({ ...v, ...patch }))));
  useEffect(() => live.start(), [live]);

  return useMemo(() => {
    const { account, db } = view;
    return {
      ...live.actions,
      backend: 'server' as const,
      ready: view.ready,
      stuck: view.stuck,
      db: db ?? EMPTY,
      yards: db ? [db] : [],
      accounts: [],
      me: account && db ? db.users.find((u) => u.id === account.id) : undefined,
      account,
      myYards: account ? view.yards : [],
      signal: view.signal,
      syncProblem: view.problem,
    };
  }, [view, live]);
}
