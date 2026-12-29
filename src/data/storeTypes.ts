import { passwordProblem } from './auth';
import type { Signal } from './keeper';
import type { Account, DB, Role, User } from './types';

/**
 * What screens get from useStore(), whichever store is behind it: the on-device demo (localStore.tsx) or the server
 * (remoteStore.tsx). Anything that may need the server returns a promise.
 */

export type NewPerson = { name: string; email: string; phone: string; password: string };
export type YardChoice = { yardName: string } | { code: string } | { later: true };

/** The outcome of a sign-in step: a problem to show, a note to show (e.g. "check your email"), and where to go. */
export type Result = {
  problem?: string;
  notice?: string;
  role?: Role;
  /** Their account is made, but no yard has the code they gave: the join page asks again, with it filled in. */
  wrongCode?: string;
  /** They were in that yard already, so it's just been opened. */
  already?: boolean;
};

export type Store = {
  ready: boolean;
  /** Signed in, but the server can't be reached and there's nothing kept on the device to show. */
  stuck?: boolean;
  /** How what's showing stands with the server. The demo has no server, so it leaves this out. */
  signal?: Signal;
  /** Doesn't wait for the next try: asks the server again now. */
  tryAgain: () => void;
  /** Gives the last changes a few seconds to reach the server. Returns how many still haven't. */
  settle: () => Promise<number>;
  /** 'demo': everything is saved on this device. 'server': accounts and yards are on the Hoof & Home server. */
  backend: 'demo' | 'server';
  /** The yard the person is signed in to. */
  db: DB;
  /** The demo's yards (every yard on this device). With the server, just the yard the person is signed in to. */
  yards: DB[];
  /** The demo's accounts. Empty with the server. */
  accounts: Account[];
  /** The person's record in the current yard, with their role there. */
  me: User | undefined;
  /** The person signed in, even before they've joined a yard. */
  account: Account | undefined;
  /** The yards the signed-in person belongs to. */
  myYards: { id: string; name: string; role: Role }[];
  /** Demo only: go straight in as anyone. */
  signIn: (userId: string, yardId?: string) => void;
  signOut: () => void;
  switchYard: (yardId: string) => void;
  /** Makes an account and either joins a yard by code, sets up a new yard, or leaves it for later. */
  signUp: (person: NewPerson, choice: YardChoice) => Promise<Result>;
  /** The signed-in person joins a yard (as a horse owner, or as staff with a staff invite code). */
  joinYard: (code: string) => Promise<Result>;
  /** The signed-in person sets up a new yard of their own. Returns a problem, if any. */
  createYard: (name: string) => Promise<string | undefined>;
  /** The signed-in person leaves the yard they're in. Returns a problem, or the yard they move to, if they're in another. */
  leaveYard: () => Promise<{ problem?: string; next?: { id: string; role: Role } }>;
  /**
   * Deletes the signed-in person's account for good: they leave every yard (their horses and requests go, invoices
   * stay with the yard) and their login is removed. Someone running a yard must remove it first. Returns a problem.
   */
  deleteAccount: () => Promise<string | undefined>;
  /** Changes the current yard's joining code. Returns a problem, if any. */
  setYardCode: (code: string) => Promise<string | undefined>;
  mutate: (recipe: (draft: DB) => void) => void;
  resetDemo: () => void;
  /** Signs in with email and password. */
  logIn: (email: string, password: string) => Promise<Result>;
  /** The signed-in person changes their password. Returns a problem, if any. */
  changePassword: (current: string, next: string) => Promise<string | undefined>;
  /** Forgotten password, step 1: emails a 6-digit code (the demo has no email, so it does nothing). */
  sendResetCode: (email: string) => Promise<Result>;
  /** Forgotten password, step 2: sets the new password (with the emailed code, on the server). */
  resetPassword: (email: string, next: string, code?: string) => Promise<Result>;
  /** Thanks another yard for telling this one about Hoof & Home, by its code. */
  applyCode: (code: string) => Promise<{ problem?: string; done?: string }>;
  /**
   * Finds out how the yard stands with its monthly payment to Hoof & Home (`db.yard.plan`), for its owner. `fresh` has the
   * server ask Stripe there and then; otherwise it answers from what it last heard, if that's recent.
   */
  checkPlan: (fresh?: boolean) => Promise<void>;
  /** Takes the yard owner to Stripe's own pages to set up the monthly payment, or to change or stop it. */
  openPlan: (what: 'pay' | 'manage') => Promise<{ problem?: string; done?: string; leaving?: boolean }>;
  /** Set when the server said no to something, so it has been taken back: what happened, in words for the person. */
  syncProblem?: string;
  /** The person has read it. */
  clearSyncProblem: () => void;
  /** Looking round the sample yard before signing up (store.tsx puts this in; the two stores leave it out). */
  tour: Tour;
};

/**
 * The sample yard, for anyone who wants to see the app before making an account: every screen, full of made-up horses,
 * as the yard owner, staff or a horse owner. It never leaves the device.
 */
export type Tour = {
  /** Looking round it now. */
  on: boolean;
  /** Go in as someone at the sample yard, or carry on as someone else there. */
  start: (as: Role) => void;
  /** Back to the welcome page. */
  end: () => void;
};

/** What each store makes for itself. */
export type BaseStore = Omit<Store, 'tour'>;

/** Checks a sign-up form before anything is made. Returns a problem, if any. */
export function signUpProblem(p: NewPerson, choice: YardChoice): string | undefined {
  if (!p.name.trim()) return 'Add your name.';
  if (!/^\S+@\S+\.\S+$/.test(p.email.trim())) return 'Add an email address, like name@example.com.';
  const weak = passwordProblem(p.password);
  if (weak) return `Password: ${weak}`;
  if ('yardName' in choice && !choice.yardName.trim()) return 'Add the name of your yard.';
  return undefined;
}
