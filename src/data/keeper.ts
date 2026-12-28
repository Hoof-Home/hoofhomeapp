import { type Change, type Changes, type Positions } from './sync';
import { beaten, changeOf, diff, isEmpty, isQuiet, positionsOf, replay } from './sync';
import type { DB } from './types';
import { uid } from './util';

/**
 * Keeps the yard on the screen in step with the server, on a good signal or a bad one.
 *
 * A change shows straight away and joins a queue, and the queue goes to the server one change at a time. With no signal
 * the queue waits, on the device, and is tried again until it goes. Before anything that has waited is sent, the yard
 * is loaded again and the waiting changes are made again on top, so they never wipe out what others did meanwhile.
 *
 * Nothing here knows about Supabase or React: remoteStore.tsx connects it to both.
 */

/** The server can't be reached just now: there's no signal, or it's too busy to answer. Worth trying again. */
export class NoSignal extends Error {
  constructor() {
    super('Network error');
    this.name = 'NoSignal';
  }
}

/** Someone else changed the same thing while ours was on its way, so nothing was saved: look again, then send it. */
export class Overtaken extends Error {
  constructor() {
    super('Someone else was changing the same thing. Please try again.');
    this.name = 'Overtaken';
  }
}

/** A yard as the server has it, with where each item comes in its list. */
export type Loaded = { db: DB; positions: Positions };

/** How what's on the screen stands with the server. */
export type Signal = {
  /** `slow`: still waiting for an answer. `lost`: it can't be reached. */
  state: 'ok' | 'slow' | 'lost';
  /** Changes made here that the server hasn't got yet (counted once the signal is slow or lost). */
  waiting: number;
  /** Showing what was here last, until the server answers. */
  old: boolean;
  /** When that was. */
  asOf?: string;
};

export const GOOD_SIGNAL: Signal = { state: 'ok', waiting: 0, old: false };

/** A change still to be sent, as it's kept on the device. */
export type Unsent = { id: string; yard: string; at: string; change: Change };

type Link = {
  /** Loads a yard. Throws NoSignal, or something else if the server won't give it. */
  load: (yardId: string) => Promise<Loaded>;
  /** Sends a change. Returns the reason if the server says no; throws NoSignal or Overtaken. */
  send: (yardId: string, rows: Changes, change: Change) => Promise<string | undefined>;
  /** The yard wouldn't load. Opens another if this person is no longer in it. */
  check: (yardId: string) => Promise<void>;
  show: (db: DB) => void;
  signal: (s: Signal) => void;
  /** Puts away the changes still to be sent, so closing the app doesn't lose them. */
  keep: (unsent: Unsent[]) => void;
  /** The server said no to a change, so it has been taken back. */
  refused: (why: string) => void;
};

type Waiting = Unsent & {
  rows: Changes;
  /** Times someone else has got in first. */
  overtaken: number;
};

/** Seconds between tries while there's no signal. */
const TRY_AFTER = [2, 4, 8, 15, 30];
/** How many times to let others in first before giving up on a change (it should never come to that). */
const MOST_OVERTAKEN = 12;
/** How long to wait for an answer before saying the signal is slow. */
const SLOW_MS = 5000;

const NOTHING: Changes = { upserts: [], deletes: [] };
const waiting = (u: Unsent): Waiting => ({ ...u, rows: NOTHING, overtaken: 0 });

export function makeKeeper(link: Link) {
  let id: string | undefined;
  let db: DB | undefined; // as it's shown: what the server has, with the waiting changes on top
  let positions: Positions = new Map();
  let queue: Waiting[] = [];
  let behind = false; // others may have changed things while we couldn't hear: load again before sending anything
  let stale = false; // someone else has changed something: load again once there's nothing to send
  let old = false;
  let heard: string | undefined; // when the server last answered
  let state: Signal['state'] = 'ok';
  let round = 0; // goes up each time a yard is opened or closed, so a late answer about the last one is ignored
  let tries = 0;
  let working: Promise<void> | undefined;
  let again: ReturnType<typeof setTimeout> | undefined;
  let slow: ReturnType<typeof setTimeout> | undefined;
  let last = GOOD_SIGNAL;

  /** Changes the person made that the server hasn't got yet. */
  const unsaved = () => queue.filter((w) => !isQuiet(w.change)).length;
  const tell = () => {
    const now: Signal = {
      state,
      waiting: state === 'ok' ? 0 : unsaved(),
      old,
      asOf: old ? heard : undefined,
    };
    if (now.state === last.state && now.waiting === last.waiting && now.old === last.old && now.asOf === last.asOf) return;
    last = now;
    link.signal(now);
  };
  const keep = () => link.keep(queue.map(({ id, yard, at, change }) => ({ id, yard, at, change })));

  /** What to send for a change. Remembers where new things went, so the next change doesn't move them again. */
  const rowsFor = (from: DB, to: DB): Changes => {
    const rows = diff(from, to, positions);
    for (const r of rows.upserts) if (typeof r.pos === 'number') positions.set(`${r.kind}:${r.id}`, r.pos);
    for (const r of rows.deletes) positions.delete(`${r.kind}:${r.id}`);
    return rows;
  };

  /** Shows what the server has now, with the changes still to be sent made again on top. */
  const put = (fresh: Loaded) => {
    positions = new Map(fresh.positions);
    let now = fresh.db;
    const was = queue;
    queue = [];
    for (const w of was) {
      const lost = beaten(w.change, now);
      if (lost?.why) link.refused(lost.why);
      if (lost) continue;
      const next = replay(w.change, now);
      const rows = rowsFor(now, next);
      // If there's nothing left to send, it had been saved, and only the answer went missing.
      if (isEmpty(rows)) continue;
      queue.push({ ...w, rows });
      now = next;
    }
    db = now;
    old = behind;
    link.show(now);
    if (was.length) keep();
  };

  const reached = () => {
    clearTimeout(slow);
    slow = undefined;
    tries = 0;
    heard = new Date().toISOString();
    if (!behind && !queue.length) state = 'ok';
    tell();
  };

  const work = async () => {
    const yard = id;
    const mine = round;
    if (!yard) return;
    while (mine === round && (behind || stale || queue.length)) {
      slow ??= setTimeout(() => {
        if (state === 'ok') state = 'slow';
        tell();
      }, SLOW_MS);
      const next = queue[0];
      try {
        if (behind || !next) {
          // Cleared first: a change heard about while it loads means loading it once more.
          behind = stale = false;
          const fresh = await link.load(yard);
          if (mine !== round) return;
          put(fresh);
        } else {
          const problem = await link.send(yard, next.rows, next.change);
          if (mine !== round) return;
          queue.shift();
          // Put the yard back as the server has it, with anything still waiting on top.
          if (problem) behind = true;
          keep();
          if (problem) link.refused(problem);
        }
        reached();
      } catch (e) {
        if (mine !== round) return;
        if (e instanceof Overtaken) {
          behind = true;
          if (++next.overtaken < MOST_OVERTAKEN) continue;
          queue.shift();
          keep();
          link.refused(e.message);
          continue;
        }
        if (!(e instanceof NoSignal)) await link.check(yard).catch(() => {});
        if (mine !== round) return;
        clearTimeout(slow);
        slow = undefined;
        behind = old = true;
        state = 'lost';
        tell();
        again = setTimeout(() => void run(), TRY_AFTER[Math.min(tries++, TRY_AFTER.length - 1)] * 1000);
        return;
      }
    }
  };

  /** Gets on with whatever needs doing now. Resolves when it's done, or when there's no signal to do it. */
  const run = (): Promise<void> => {
    clearTimeout(again);
    again = undefined;
    working ??= work().finally(() => {
      working = undefined;
      // Something came in as it was finishing, or another yard has been opened.
      if (id && !again && (behind || stale || queue.length)) void run();
    });
    return working;
  };

  const close = () => {
    round++;
    clearTimeout(again);
    clearTimeout(slow);
    again = slow = undefined;
    id = db = heard = undefined;
    positions = new Map();
    queue = [];
    behind = stale = old = false;
    state = 'ok';
    tries = 0;
    tell();
  };

  return {
    /** The yard that's open. */
    yard: () => id,
    db: () => db,
    /** Whether there's anything still to send, or on its way. */
    busy: () => queue.length > 0 || !!working,
    /** When the server last answered. */
    heard: () => heard,
    /** Opens a yard just loaded from the server, with any changes that were still to be sent when the app last closed. */
    open(yardId: string, fresh: Loaded, unsent: Unsent[] = []) {
      close();
      id = yardId;
      heard = new Date().toISOString();
      queue = unsent.map(waiting);
      put(fresh);
      void run();
    },
    /** Opens a yard from the copy kept on the device, and asks the server for the latest. */
    openCopy(yardId: string, copy: DB, at: string, unsent: Unsent[] = []) {
      close();
      id = yardId;
      db = unsent.reduce((d, u) => (beaten(u.change, d) ? d : replay(u.change, d)), copy);
      positions = positionsOf(db);
      heard = at;
      behind = old = true;
      queue = unsent.map(waiting);
      link.show(db);
      tell();
      void run();
    },
    close,
    /** Makes a change: on the screen now, and on the server as soon as it can be. */
    change(recipe: (draft: DB) => void) {
      if (!id || !db) return;
      const to = structuredClone(db);
      recipe(to);
      const rows = rowsFor(db, to);
      if (isEmpty(rows)) return;
      const change = changeOf(db, to, rows);
      queue.push({ id: uid('c'), yard: id, at: new Date().toISOString(), change, rows, overtaken: 0 });
      db = to;
      link.show(to);
      keep();
      tell();
      void run();
    },
    /** Someone else has changed the yard. */
    refresh(): Promise<void> {
      stale = !!id;
      return run();
    },
    /** We may have missed things: the app has been in the background, or the signal is back. */
    catchUp(): Promise<void> {
      behind = old = !!id;
      tell();
      return run();
    },
    /**
     * Sends everything that's waiting, if there's signal, for up to so many seconds. Returns how many changes are still
     * waiting after that.
     */
    async settle(seconds: number): Promise<number> {
      await Promise.race([run(), new Promise((done) => setTimeout(done, seconds * 1000))]);
      return unsaved();
    },
    /**
     * Makes a change only if the server takes it there and then, for something that can't wait (leaving the yard). It
     * isn't put on the screen. Returns the problem, if there is one.
     */
    async ask(recipe: (draft: DB) => void): Promise<string | undefined> {
      for (let n = 0; ; n++) {
        await run();
        if (!id || !db || behind || queue.length) return new NoSignal().message;
        const to = structuredClone(db);
        recipe(to);
        const rows = diff(db, to, positions);
        try {
          return await link.send(id, rows, changeOf(db, to, rows));
        } catch (e) {
          if (!(e instanceof Overtaken) || n > 2) return e instanceof Error ? e.message : String(e);
          behind = true;
        }
      }
    },
    /** The device says it has no signal. */
    offline() {
      if (!id) return;
      state = 'lost';
      behind = old = true;
      tell();
      if (!working) again ??= setTimeout(() => void run(), TRY_AFTER[0] * 1000);
    },
  };
}

export type Keeper = ReturnType<typeof makeKeeper>;
