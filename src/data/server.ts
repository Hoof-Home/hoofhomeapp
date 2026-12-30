import type { User as AuthUser } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { type Loaded, NoSignal, Overtaken } from './keeper';
import { type Change, type Changes, type Row, KINDS, fromRows, settingsOf, toRows } from './sync';
import type { Account, Role, YardPlan } from './types';
import { blankYard } from './yards';

/**
 * Talking to the Hoof & Home server (Supabase): loading a yard, saving a change to it, and who is in which yard. The
 * server checks every request against the person's role (supabase/migrations). remoteStore.tsx decides when to ask.
 */

const PAGE = 1000; // the server's most rows per request
const AT_ONCE = 8; // most saves to have on the go together
const IDS = 100; // most things to name in one removal, so the address doesn't get too long

export type Membership = { id: string; name: string; role: Role };

export const sb = () => {
  if (!supabase) throw new Error('No server configured');
  return supabase;
};

/** Makes the server's messages friendlier. */
export function say(message: string | undefined): string {
  const m = message ?? '';
  if (/invalid login credentials/i.test(m)) return 'That email and password don’t match. Check them, or reset your password.';
  if (/email not confirmed/i.test(m)) return 'Confirm your email address first: open the link we emailed you, then log in.';
  if (/already registered|already been registered/i.test(m))
    return 'There is already an account with that email. Log in instead.';
  if (/token has expired|otp.*(invalid|expired)|invalid.*otp/i.test(m))
    return 'That code isn’t right or has run out. Ask for a new one.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
  if (/failed to fetch|network|load failed|abort/i.test(m)) return 'Can’t reach Hoof & Home. Check your signal and try again.';
  return m.replace(/(\w)'(\w)/g, '$1’$2') || 'Something went wrong. Please try again.';
}

export const why = (e: unknown): string => say(e instanceof Error ? e.message : undefined);

type Answer = { error: { message: string; code?: string } | null; status: number };

/** Why the server said no, if it did. Throws NoSignal if it never answered, or was too busy to. */
function refusal({ error, status }: Answer): string | undefined {
  if (!error) return undefined;
  const code = error.code ?? '';
  const busy =
    status === 0 ||
    [401, 408, 425, 429].includes(status) ||
    (status >= 500 && code.length !== 5) || // the database's own codes have five letters; anything else never got to it
    /^(08|40|53|57)/.test(code); // it was restarting, overloaded, or two changes got in each other's way
  if (!busy) return error.message;
  // It thinks the sign-in has run out (a phone's clock can be slow), so ask for a new one before trying again.
  if (status === 401) void sb().auth.refreshSession();
  throw new NoSignal();
}

/** The answer, or an error to say why not. */
function need<T>(a: Answer & { data: T }): NonNullable<T> {
  const no = refusal(a);
  if (no || a.data === null || a.data === undefined) throw new Error(no ?? 'Something went wrong. Please try again.');
  return a.data;
}

/**
 * The person signed in on this device. Throws NoSignal if their sign-in needs renewing and the server can't be reached:
 * asking for anything before then would get a stranger's answer, which is that there's nothing here.
 */
export async function signedIn(): Promise<AuthUser> {
  const { data } = await sb().auth.getSession();
  if (!data.session) throw new NoSignal();
  return data.session.user;
}

export function accountOf(user: AuthUser): Account {
  const meta = (user.user_metadata ?? {}) as { name?: string; phone?: string };
  const email = user.email ?? '';
  return { id: user.id, name: meta.name || email.split('@')[0], email, phone: meta.phone ?? '' };
}

/** The yards this person is in, oldest first. */
export async function yardsOf(userId: string): Promise<Membership[]> {
  const [mine, yards] = await Promise.all([
    sb().from('memberships').select('yard_id, role').eq('user_id', userId).order('created_at'),
    // The server only shows people the yards they're in.
    sb().from('yards').select('id, name:settings->>name'),
  ]);
  const names = new Map((need(yards) as { id: string; name: string | null }[]).map((y) => [y.id, y.name ?? 'Your yard']));
  return (need(mine) as { yard_id: string; role: Role }[])
    .filter((m) => names.has(m.yard_id))
    .map((m) => ({ id: m.yard_id, name: names.get(m.yard_id)!, role: m.role }));
}

/** Links anything a yard owner set up for this person before they had an account. Returns how many yards that added. */
export async function claimInvites(): Promise<number> {
  const a = await sb().rpc('claim_invites');
  refusal(a);
  return typeof a.data === 'number' ? a.data : 0;
}

/**
 * Takes out anyone whose notice has run out, this person included, in the yards they're in. Returns how many went. If the
 * server doesn't know how yet (the migration hasn't been run), nobody goes and the app carries on.
 */
export async function endNotices(): Promise<number> {
  const a = await sb().rpc('end_notices');
  refusal(a);
  return typeof a.data === 'number' ? a.data : 0;
}

/** Joins a yard with its code, or finds the yard if they're in it already. Returns why not, if it can't. */
export async function joinWith(
  code: string,
  who: Account,
): Promise<{ yardId: string; role: Role; already: boolean } | { problem: string }> {
  const a = await sb().rpc('join_yard', { p_code: code, p_name: who.name, p_phone: who.phone });
  const no = refusal(a);
  const r = (a.data ?? {}) as { problem?: string; yardId?: string; role?: Role };
  if (r.yardId && r.role) return { yardId: r.yardId, role: r.role, already: false };
  const name = /^You're already part of (.*)\.$/.exec(r.problem ?? '')?.[1];
  const theirs = name && (await yardsOf(who.id)).find((y) => y.name === name);
  return theirs ? { yardId: theirs.id, role: theirs.role, already: true } : { problem: say(no ?? r.problem) };
}

/**
 * When each record was last changed, as we last saw it: `kind:id` to the server's own time. A change is only saved over
 * the version it was made to (see saveRows). The yard's settings are under `yard`.
 */
export type Seen = Map<string, string>;

type Stamped = Row & { updated_at: string };

/** Loads a yard: everything in it that this person may see. */
export async function loadYard(yardId: string): Promise<Loaded & { seen: Seen }> {
  const rows: Stamped[] = [];
  const page = async (from: number): Promise<void> => {
    const got = need(
      await sb()
        .from('records')
        .select('kind, id, data, pos, updated_at')
        .eq('yard_id', yardId)
        .order('kind')
        .order('id')
        .range(from, from + PAGE - 1),
    ) as Stamped[];
    rows.push(...got);
    if (got.length === PAGE) await page(from + PAGE);
  };
  const [yard, codes] = await Promise.all([
    sb().from('yards').select('id, created_at, settings, former, updated_at').eq('id', yardId).single(),
    // Everything it has, as `plan` isn't there until its migration has been run. Only the yard owner is sent any of it.
    sb().from('yard_codes').select('*').eq('yard_id', yardId).maybeSingle(),
    page(0),
  ]);
  refusal(codes);
  const y = need(yard);
  const seen: Seen = new Map(rows.map((r) => [`${r.kind}:${r.id}`, r.updated_at]));
  seen.set('yard', y.updated_at);
  return { ...fromRows(y, codes.data ?? null, rows), seen };
}

/** The server's time as it goes back in a question. A plus sign in an address can be read as a space. */
const at = (stamp: string) => stamp.replace(/\+00(:?00)?$/, 'Z');

/** Whether one of the server's times is later than another, to the last digit, however each is written. */
export function isLater(a: string, b: string | undefined): boolean {
  const [x, y] = [a, b ?? ''].map((t) => {
    const [, day, time, part = ''] = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(?:\.(\d+))?/.exec(t) ?? [];
    return day ? `${day} ${time}.${part.padEnd(6, '0')}` : '';
  });
  return x > y;
}

/**
 * Saves rows of one kind, each only if nobody has changed it since we last saw it. Two people can write in the same chat
 * at the same moment, and each row holds the whole chat, so without this one of them would wipe out the other.
 */
async function saveRows(yardId: string, rows: Row[], seen: Seen): Promise<string | undefined> {
  const key = (r: { kind: string; id: string }) => `${r.kind}:${r.id}`;
  const saved = (done: { kind: string; id: string; updated_at: string }[] | null) => {
    for (const r of done ?? []) seen.set(key(r), r.updated_at);
    return !!done?.length;
  };
  const added = rows.filter((r) => !seen.has(key(r)));
  if (added.length) {
    const a = await sb()
      .from('records')
      .insert(added.map((r) => ({ yard_id: yardId, kind: r.kind, id: r.id, data: r.data, pos: r.pos ?? null })))
      .select('kind, id, updated_at');
    if (a.error?.code === '23505') throw new Overtaken(); // someone else has just added the same thing
    const no = refusal(a);
    if (no) return no;
    saved(a.data);
  }
  const changed = rows.filter((r) => seen.has(key(r)) && !added.includes(r));
  for (let i = 0; i < changed.length; i += AT_ONCE) {
    const answers = await Promise.all(
      changed.slice(i, i + AT_ONCE).map((r) =>
        sb()
          .from('records')
          .update({ data: r.data, pos: r.pos ?? null })
          .eq('yard_id', yardId)
          .eq('kind', r.kind)
          .eq('id', r.id)
          .eq('updated_at', at(seen.get(key(r))!))
          .select('kind, id, updated_at'),
      ),
    );
    const no = answers.map(refusal).find(Boolean);
    if (no) return no;
    if (!answers.map((a) => saved(a.data)).every(Boolean)) throw new Overtaken();
  }
  return undefined;
}

/**
 * Kinds that only one side writes (reminders, the yard's private notes), so they're saved over whatever is there. The
 * server doesn't say when, as the person may not be allowed to read what they've sent someone else.
 */
export const untimed = (kind: string) => kind === 'notifications' || kind.startsWith('private_');

/** Adds rows, or changes them if they're there. */
async function putRows(yardId: string, rows: Row[]): Promise<string | undefined> {
  // See supabase/migrations/20261217000000_save_records.sql.
  const a = await sb().rpc('save_records', {
    p_yard: yardId,
    p_rows: rows.map((r) => ({ kind: r.kind, id: r.id, data: r.data, pos: r.pos ?? null })),
  });
  if (a.error?.code === '23505') throw new Overtaken();
  return refusal(a);
}

/**
 * Sends a change to the server: the yard's settings, then added and changed rows (people first, a horse before its
 * visits), then removals (people last). Returns the reason, if the server refused any of it.
 */
export async function sendChange(yardId: string, c: Changes, seen: Seen, me?: Role): Promise<string | undefined> {
  if (c.settings) {
    if (me !== 'yard') return 'Only the yard owner can change the yard’s settings.';
    const a = await sb()
      .from('yards')
      .update({ settings: c.settings })
      .eq('id', yardId)
      .eq('updated_at', at(seen.get('yard') ?? ''))
      .select('updated_at');
    const no = refusal(a);
    if (no) return no;
    if (!a.data?.length) throw new Overtaken();
    seen.set('yard', a.data[0].updated_at);
  }
  for (const kind of KINDS.flatMap((k) => [k, `private_${k}`])) {
    const rows = c.upserts.filter((r) => r.kind === kind);
    if (!rows.length) continue;
    const no = await (untimed(kind) ? putRows(yardId, rows) : saveRows(yardId, rows, seen));
    if (no) return no;
  }
  for (const kind of new Set(c.deletes.map((d) => d.kind))) {
    const ids = c.deletes.filter((d) => d.kind === kind).map((d) => d.id);
    for (let i = 0; i < ids.length; i += IDS) {
      const some = ids.slice(i, i + IDS);
      const no = refusal(await sb().from('records').delete().eq('yard_id', yardId).eq('kind', kind).in('id', some));
      if (no) return no;
      for (const id of some) seen.delete(`${kind}:${id}`);
    }
  }
  return undefined;
}

/** A person's name, email and mobile follow them to every yard they're in, so a change to their own goes to all of them. */
export async function syncProfile(change: Change, myId: string): Promise<void> {
  const mine = change.items.find((x) => x.kind === 'users' && x.id === myId);
  const [was, now] = [mine?.was, mine?.now] as (Account | undefined)[];
  if (!was || !now || (was.name === now.name && was.email === now.email && was.phone === now.phone)) return;
  await sb().rpc('sync_profile', { p_name: now.name, p_email: now.email, p_phone: now.phone });
  await sb().auth.updateUser({ data: { name: now.name, phone: now.phone } });
}

/** Sets up a new yard on the server for this person, who becomes its yard owner. Returns its id. */
export async function makeYard(owner: Account, name: string): Promise<string> {
  const y = blankYard({ yards: [], accounts: [] }, name, owner);
  const a = await sb().rpc('create_yard', {
    p_id: y.yard.id,
    p_settings: settingsOf(y.yard),
    p_codes: { code: y.yard.code, staffCode: y.yard.staffCode, referralCode: y.yard.referralCode },
    p_records: toRows(y),
  });
  const no = refusal(a);
  if (no) throw new Error(no);
  return y.yard.id;
}

/**
 * How a yard stands with its monthly payment to us, for its owner. `fresh` has the server ask Stripe there and then.
 * Nothing if the server doesn't know how to say yet (supabase/migrations/20270101000000_yard_plans.sql hasn't been run).
 */
export async function askPlan(yardId: string, fresh: boolean): Promise<YardPlan | undefined> {
  const a = await sb().rpc('yard_plan', { p_yard: yardId, p_fresh: fresh });
  return refusal(a) ? undefined : ((a.data as YardPlan | null) ?? undefined);
}

/** The address of Stripe's page to set up the monthly payment, or to change or stop it. It comes back to the app after. */
export async function planPage(
  yardId: string,
  what: 'pay' | 'manage',
): Promise<{ url?: string; problem?: string; done?: string }> {
  const app = `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}`;
  const back = { p_yard: yardId, p_back: `${app}/yard-settings?tab=Subscription` };
  const a = await (what === 'pay'
    ? sb().rpc('pay_for_yard', { ...back, p_paid: `${app}/paid` })
    : sb().rpc('manage_yard_plan', back));
  const no = refusal(a);
  return no ? { problem: say(no) } : (a.data as { url?: string; problem?: string; done?: string });
}

/**
 * Where the confirm-your-email link comes back to: the log-in page of this app (the web page it's open on, or the
 * phone app). Supabase only uses it if it's in Authentication → URL Configuration → Redirect URLs; otherwise it
 * falls back to the Site URL there.
 */
export function confirmedUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined')
    return `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}/login?confirmed=1`;
  return Linking.createURL('/login', { queryParams: { confirmed: '1' } });
}
